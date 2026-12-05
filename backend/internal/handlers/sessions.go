package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"consensus/internal/auth"
	"consensus/internal/models"
	"consensus/internal/scoring"
	"consensus/internal/ws"
)

type createSessionRequest struct {
	Name                  string                   `json:"name"`
	Rubric                []models.RubricDimension `json:"rubric"`
	DisagreementThreshold *float64                 `json:"disagreement_threshold"`
	Blind                 *bool                    `json:"blind"`
}

// CreateSession creates a new review session. If no rubric is supplied,
// the default three-dimension rubric is used. Sessions are blind (see
// models.Session.Blind) unless the request says "blind": false. The creator's identity comes
// from the authenticated request context — this route sits behind
// auth.RequireAuth, so UserEmail(r) is always populated.
func (h *Handler) CreateSession(w http.ResponseWriter, r *http.Request) {
	var req createSessionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "name is required")
		return
	}

	rubric := req.Rubric
	if len(rubric) == 0 {
		rubric = models.DefaultRubric()
	}
	rubric, err := scoring.ValidateRubric(rubric)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	threshold := models.DefaultDisagreementThreshold
	if req.DisagreementThreshold != nil {
		threshold = *req.DisagreementThreshold
	}
	if err := scoring.ValidateThreshold(threshold); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	blind := true
	if req.Blind != nil {
		blind = *req.Blind
	}

	createdBy := auth.UserEmail(r)
	if createdBy == "" {
		writeError(w, http.StatusUnauthorized, "not authenticated")
		return
	}

	session := models.Session{
		Name:                  req.Name,
		CreatedAt:             time.Now().UTC(),
		CreatedBy:             createdBy,
		Rubric:                rubric,
		DisagreementThreshold: threshold,
		Members:               []string{createdBy},
		Blind:                 blind,
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	res, err := h.DB.Sessions.InsertOne(ctx, session)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create session")
		return
	}
	session.ID = res.InsertedID.(primitive.ObjectID)

	writeJSON(w, http.StatusCreated, session)
}

// ListSessions returns every session the caller is a member of (creator or
// invited), newest first — sessions they're not part of don't appear here
// or anywhere else; this is the private/scoped-access boundary.
func (h *Handler) ListSessions(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}})
	cur, err := h.DB.Sessions.Find(ctx, bson.M{"members": auth.UserEmail(r)}, opts)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list sessions")
		return
	}
	defer cur.Close(ctx)

	sessions := []models.Session{}
	if err := cur.All(ctx, &sessions); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to read sessions")
		return
	}

	writeJSON(w, http.StatusOK, sessions)
}

type inviteMemberRequest struct {
	Email string `json:"email"`
}

// InviteMember adds an email to a session's member list, granting it
// access. The email must already be on the team's global allowlist —
// inviting someone is how an allowlisted teammate gets into *this*
// session, not a way around the team allowlist itself. Sits behind
// RequireSessionMember, so only an existing member can invite someone
// else.
func (h *Handler) InviteMember(w http.ResponseWriter, r *http.Request) {
	sessionID, ok := parseObjectID(w, chi.URLParam(r, "sessionID"))
	if !ok {
		return
	}

	var req inviteMemberRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || !strings.Contains(email, "@") {
		writeError(w, http.StatusBadRequest, "a valid email is required")
		return
	}
	if !auth.Allowed(email, h.AllowedEmails) {
		writeError(w, http.StatusBadRequest, "this email is not on the team's approved list")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	res, err := h.DB.Sessions.UpdateOne(ctx, bson.M{"_id": sessionID}, bson.M{"$addToSet": bson.M{"members": email}})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to invite")
		return
	}
	if res.MatchedCount == 0 {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}

	// Members who have the session open see the new member at once.
	var updated models.Session
	if err := h.DB.Sessions.FindOne(ctx, bson.M{"_id": sessionID}).Decode(&updated); err == nil {
		h.Hub.Broadcast(updated.ID.Hex(), ws.TypeSessionUpdate, updated)
	}

	writeJSON(w, http.StatusOK, map[string]string{"email": email})
}

// GetSession returns a single session by ID (already loaded by
// RequireSessionMember).
func (h *Handler) GetSession(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, currentSession(r))
}

type setBlindRequest struct {
	Blind *bool `json:"blind"`
}

// SetBlind turns blind scoring on or off and returns the updated session.
// Only the session's creator may change it, and only before anyone has
// scored, because switching after that would either reveal scores people
// gave expecting them hidden, or hide ones already seen.
func (h *Handler) SetBlind(w http.ResponseWriter, r *http.Request) {
	session := currentSession(r)
	caller := auth.UserEmail(r)

	var req setBlindRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Blind == nil {
		writeError(w, http.StatusBadRequest, `body must be {"blind": true} or {"blind": false}`)
		return
	}
	if caller != session.CreatedBy {
		writeError(w, http.StatusForbidden, "only the session's creator can change blind scoring")
		return
	}
	if session.Blind == *req.Blind {
		writeJSON(w, http.StatusOK, session)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	const locked = "blind scoring can't be changed once scoring has started"
	// Sessions scored before scoring_started_at existed don't have it, so
	// check for scores directly as well.
	if n, err := h.DB.Scores.CountDocuments(ctx, bson.M{"session_id": session.ID}, options.Count().SetLimit(1)); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to check for scores")
		return
	} else if n > 0 {
		writeError(w, http.StatusConflict, locked)
		return
	}

	// Conditional on scoring not having started, so a score that lands
	// between the check above and this write still locks the setting
	// (SubmitScore sets scoring_started_at before saving the score).
	var updated models.Session
	err := h.DB.Sessions.FindOneAndUpdate(ctx,
		bson.M{"_id": session.ID, "created_by": caller, "scoring_started_at": bson.M{"$exists": false}},
		bson.M{"$set": bson.M{"blind": *req.Blind}},
		options.FindOneAndUpdate().SetReturnDocument(options.After),
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		writeError(w, http.StatusConflict, locked)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update session")
		return
	}

	h.Hub.Broadcast(updated.ID.Hex(), ws.TypeSessionUpdate, updated)
	writeJSON(w, http.StatusOK, updated)
}
