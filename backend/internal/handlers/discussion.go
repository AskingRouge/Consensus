package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"consensus/internal/auth"
	"consensus/internal/discussion"
	"consensus/internal/models"
	"consensus/internal/ws"
)

type setDiscussionRequest struct {
	// Discussed: true marks the item discussed, false reopens it.
	Discussed *bool `json:"discussed"`
}

// SetDiscussion marks an item discussed ({"discussed": true}) or reopens
// it ({"discussed": false}) and returns the updated item. Any session
// member may do either. Only an item that currently needs discussion can
// be marked discussed; marking an already-discussed item, or reopening one
// that isn't discussed, changes nothing and returns the item as it is.
// Scores, the flag, and the disagreeing dimensions are never touched. In a
// blind session a member must have scored the item first.
func (h *Handler) SetDiscussion(w http.ResponseWriter, r *http.Request) {
	sessionID, ok := parseObjectID(w, chi.URLParam(r, "sessionID"))
	if !ok {
		return
	}
	itemID, ok := parseObjectID(w, chi.URLParam(r, "itemID"))
	if !ok {
		return
	}

	member := auth.UserEmail(r)
	if member == "" {
		writeError(w, http.StatusUnauthorized, "not authenticated")
		return
	}

	var req setDiscussionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Discussed == nil {
		writeError(w, http.StatusBadRequest, `body must be {"discussed": true} or {"discussed": false}`)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	var item models.Item
	switch err := h.DB.Items.FindOne(ctx, bson.M{"_id": itemID, "session_id": sessionID}).Decode(&item); {
	case err == mongo.ErrNoDocuments:
		writeError(w, http.StatusNotFound, "item not found in this session")
		return
	case err != nil:
		writeError(w, http.StatusInternalServerError, "failed to look up item")
		return
	}

	// In a blind session you can't see an item's flag or discussion state
	// until you've scored it, so you can't change it either. This check
	// comes first so the answer doesn't reveal whether the item is flagged.
	session := currentSession(r)
	if session.Blind {
		scored, err := h.hasScored(ctx, itemID, member)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to look up item")
			return
		}
		if !scored {
			writeError(w, http.StatusConflict, "this is a blind session: score this item before changing its discussion state")
			return
		}
	}

	now := time.Now().UTC()
	var filter bson.M
	var next models.Discussion
	if *req.Discussed {
		if discussion.IsDiscussed(item.Discussion) {
			writeJSON(w, http.StatusOK, item)
			return
		}
		if !item.Flagged {
			writeError(w, http.StatusConflict, "only an item that needs discussion can be marked discussed")
			return
		}
		// Conditional on the state we just checked, so two members
		// marking at once record one discussion, not two.
		filter = bson.M{"_id": itemID, "flagged": true, "discussion.status": bson.M{"$ne": models.DiscussionDiscussed}}
		next = discussion.Mark(member, now)
	} else {
		if !discussion.IsDiscussed(item.Discussion) {
			writeJSON(w, http.StatusOK, item)
			return
		}
		filter = bson.M{"_id": itemID, "discussion.status": models.DiscussionDiscussed}
		next = discussion.Reopen(*item.Discussion, member, models.ReopenManual, now)
	}

	var updated models.Item
	err := h.DB.Items.FindOneAndUpdate(ctx, filter,
		bson.M{"$set": bson.M{"discussion": next}},
		options.FindOneAndUpdate().SetReturnDocument(options.After),
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		// The item changed between our read and this write (another
		// member got there first, or a score cleared the flag). Return
		// what it is now rather than overwriting it.
		if err := h.DB.Items.FindOne(ctx, bson.M{"_id": itemID}).Decode(&updated); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to reload item")
			return
		}
		writeJSON(w, http.StatusOK, updated)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update discussion state")
		return
	}

	h.broadcastItemEvent(ctx, session, itemID, ws.TypeItemUpdate, updated)
	writeJSON(w, http.StatusOK, updated)
}
