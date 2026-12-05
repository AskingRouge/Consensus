package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"consensus/internal/auth"
	"consensus/internal/blind"
	"consensus/internal/discussion"
	"consensus/internal/models"
	"consensus/internal/scoring"
	"consensus/internal/ws"
)

// ScoreUpdate is the shape returned by SubmitScore and broadcast to every
// connected client on ws.TypeScoreUpdate. Using one type for both means
// the REST response is fully sufficient on its own — a reviewer whose
// WebSocket happened to be disconnected at the moment they submitted
// still ends up with a correct, up-to-date view of the item's flag status
// from the HTTP response alone, with the WebSocket purely as a live
// convenience for everyone else.
type ScoreUpdate struct {
	Score                 models.Score `json:"score"`
	Flagged               bool         `json:"flagged"`
	DisagreeingDimensions []string     `json:"disagreeing_dimensions,omitempty"`
	// Discussion is the item's discussion state after this score, which
	// may have reopened it automatically. Omitted when the item has never
	// been marked discussed.
	Discussion *models.Discussion `json:"discussion,omitempty"`
}

// hiddenScoreUpdate is the live update sent instead of ScoreUpdate to a
// member of a blind session who hasn't scored the item: who scored and
// when, with no values, flag or discussion state. It has no "flagged"
// field at all, so a client can't mistake it for "reviewers agree".
type hiddenScoreUpdate struct {
	Score  models.Score `json:"score"`
	Hidden bool         `json:"hidden"`
}

type submitScoreRequest struct {
	RubricScores map[string]float64 `json:"rubric_scores"`
}

// SubmitScore creates or updates the caller's score for one item (one
// score per reviewer per item — resubmitting overwrites, it doesn't add a
// second score), recomputes whether the item now needs discussion across
// every reviewer's score, persists that onto the item, and broadcasts the
// result to every client connected to the session.
func (h *Handler) SubmitScore(w http.ResponseWriter, r *http.Request) {
	sessionID, ok := parseObjectID(w, chi.URLParam(r, "sessionID"))
	if !ok {
		return
	}
	itemID, ok := parseObjectID(w, chi.URLParam(r, "itemID"))
	if !ok {
		return
	}

	reviewer := auth.UserEmail(r)
	if reviewer == "" {
		writeError(w, http.StatusUnauthorized, "not authenticated")
		return
	}

	var req submitScoreRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	session := currentSession(r)

	if err := h.DB.Items.FindOne(ctx, bson.M{"_id": itemID, "session_id": sessionID}).Err(); err == mongo.ErrNoDocuments {
		writeError(w, http.StatusNotFound, "item not found in this session")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to look up item")
		return
	}

	validated, err := scoring.ValidateRubricScores(req.RubricScores, session.Rubric)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// Record that scoring has started before the score itself lands. That
	// locks the blind setting (SetBlind only changes a session without
	// scoring_started_at), so from here on the session re-read below is
	// the setting every reviewer of this session is held to.
	if err := h.DB.Sessions.FindOneAndUpdate(ctx,
		bson.M{"_id": sessionID},
		mongo.Pipeline{{{Key: "$set", Value: bson.M{
			"scoring_started_at": bson.M{"$ifNull": bson.A{"$scoring_started_at", time.Now().UTC()}},
		}}}},
		options.FindOneAndUpdate().SetReturnDocument(options.After),
	).Decode(&session); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load session")
		return
	}

	filter := bson.M{"item_id": itemID, "reviewer_email": reviewer}
	updateDoc := bson.M{"$set": bson.M{
		"item_id":        itemID,
		"session_id":     sessionID,
		"reviewer_email": reviewer,
		"rubric_scores":  validated,
		"submitted_at":   time.Now().UTC(),
	}}
	opts := options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)
	var score models.Score
	if err := h.DB.Scores.FindOneAndUpdate(ctx, filter, updateDoc, opts).Decode(&score); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save score")
		return
	}

	result, prev, allScores, err := h.recomputeItemFlag(ctx, itemID, session.Rubric, session.DisagreementThreshold)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update disagreement flag")
		return
	}

	disc, err := h.autoReopenIfNewDisagreement(ctx, itemID, prev, result, reviewer)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update discussion state")
		return
	}

	payload := ScoreUpdate{Score: score, Flagged: result.Flagged, DisagreeingDimensions: result.DisagreeingDimensions, Discussion: disc}
	h.broadcastScoreUpdate(session, allScores, payload)

	writeJSON(w, http.StatusOK, payload)
}

// broadcastScoreUpdate sends payload to every connected member. In a blind
// session, members who haven't scored the item get only who scored it and
// when; the reviewer who submitted has scored it by now, so they always
// get the full update.
func (h *Handler) broadcastScoreUpdate(session models.Session, allScores []models.Score, payload ScoreUpdate) {
	if !session.Blind {
		h.Hub.Broadcast(session.ID.Hex(), ws.TypeScoreUpdate, payload)
		return
	}
	scorers := map[string]bool{}
	for _, s := range allScores {
		scorers[s.ReviewerEmail] = true
	}
	hidden := hiddenScoreUpdate{
		Score:  blind.Score(session, nil, "", payload.Score),
		Hidden: true,
	}
	h.Hub.BroadcastEach(session.ID.Hex(), ws.TypeScoreUpdate, func(email string) interface{} {
		if scorers[email] {
			return payload
		}
		return hidden
	})
}

// recomputeItemFlag re-reads every score on itemID, runs disagreement
// detection, and persists the result onto the item document. It also
// returns the item as it was just before that write, so the caller can see
// which dimensions this score newly made disagree, and the scores it read.
func (h *Handler) recomputeItemFlag(ctx context.Context, itemID primitive.ObjectID, rubric []models.RubricDimension, threshold float64) (scoring.Result, models.Item, []models.Score, error) {
	cur, err := h.DB.Scores.Find(ctx, bson.M{"item_id": itemID})
	if err != nil {
		return scoring.Result{}, models.Item{}, nil, err
	}
	var allScores []models.Score
	if err := cur.All(ctx, &allScores); err != nil {
		return scoring.Result{}, models.Item{}, nil, err
	}

	result := scoring.Detect(allScores, rubric, threshold)

	var prev models.Item
	err = h.DB.Items.FindOneAndUpdate(ctx, bson.M{"_id": itemID}, bson.M{"$set": bson.M{
		"flagged":                result.Flagged,
		"disagreeing_dimensions": result.DisagreeingDimensions,
	}}, options.FindOneAndUpdate().SetReturnDocument(options.Before)).Decode(&prev)
	return result, prev, allScores, err
}

// autoReopenIfNewDisagreement reopens a discussed item when this score
// introduced a dimension that wasn't disagreeing before it landed, and
// returns the item's discussion state afterwards. The update is
// conditional on the item still being discussed, so it can't clobber a
// member's concurrent mark or reopen.
func (h *Handler) autoReopenIfNewDisagreement(ctx context.Context, itemID primitive.ObjectID, prev models.Item, result scoring.Result, reviewer string) (*models.Discussion, error) {
	if !discussion.ShouldAutoReopen(prev.Discussion, prev.DisagreeingDimensions, result.DisagreeingDimensions) {
		return prev.Discussion, nil
	}

	reopened := discussion.Reopen(*prev.Discussion, reviewer, models.ReopenNewDisagreement, time.Now().UTC())
	var after models.Item
	err := h.DB.Items.FindOneAndUpdate(ctx,
		bson.M{"_id": itemID, "discussion.status": models.DiscussionDiscussed},
		bson.M{"$set": bson.M{"discussion": reopened}},
		options.FindOneAndUpdate().SetReturnDocument(options.After),
	).Decode(&after)
	if err == mongo.ErrNoDocuments {
		// A member changed it in the meantime; report what's there now.
		var current models.Item
		if err := h.DB.Items.FindOne(ctx, bson.M{"_id": itemID}).Decode(&current); err != nil {
			return nil, err
		}
		return current.Discussion, nil
	}
	if err != nil {
		return nil, err
	}
	return after.Discussion, nil
}

// ListScores returns every score submitted anywhere in the session — the
// frontend groups these by item itself. In a blind session, other
// reviewers' scores on items the caller hasn't scored come back with
// "hidden": true and no rubric_scores.
func (h *Handler) ListScores(w http.ResponseWriter, r *http.Request) {
	sessionID, ok := parseObjectID(w, chi.URLParam(r, "sessionID"))
	if !ok {
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	cur, err := h.DB.Scores.Find(ctx, bson.M{"session_id": sessionID})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list scores")
		return
	}
	defer cur.Close(ctx)

	scores := []models.Score{}
	if err := cur.All(ctx, &scores); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to read scores")
		return
	}

	session := currentSession(r)
	viewer := auth.UserEmail(r)
	scored := blind.ScoredBy(scores, viewer)
	writeJSON(w, http.StatusOK, blind.Scores(session, scored, viewer, scores))
}
