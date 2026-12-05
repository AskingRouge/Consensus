package handlers

import (
	"context"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/blind"
	"consensus/internal/models"
)

// scoredItems returns the items email has scored in session. In an open
// session nothing is hidden, so it skips the query and returns nil.
func (h *Handler) scoredItems(ctx context.Context, session models.Session, email string) (blind.ItemSet, error) {
	if !session.Blind {
		return nil, nil
	}
	scores, err := findAll[models.Score](ctx, h.DB.Scores, bson.M{"session_id": session.ID, "reviewer_email": email})
	if err != nil {
		return nil, err
	}
	return blind.ScoredBy(scores, email), nil
}

// hasScored reports whether email has scored itemID.
func (h *Handler) hasScored(ctx context.Context, itemID primitive.ObjectID, email string) (bool, error) {
	n, err := h.DB.Scores.CountDocuments(ctx, bson.M{"item_id": itemID, "reviewer_email": email})
	return n > 0, err
}

// scorersOf returns everyone who has scored itemID.
func (h *Handler) scorersOf(ctx context.Context, itemID primitive.ObjectID) (map[string]bool, error) {
	emails, err := h.DB.Scores.Distinct(ctx, "reviewer_email", bson.M{"item_id": itemID})
	if err != nil {
		return nil, err
	}
	out := make(map[string]bool, len(emails))
	for _, e := range emails {
		if s, ok := e.(string); ok {
			out[s] = true
		}
	}
	return out, nil
}

// broadcastItemEvent sends an event about itemID to the session: to
// everyone in an open session, and in a blind session only to members
// who have scored that item. A failed lookup of who has scored sends
// nothing rather than risk sending results to the wrong people; clients
// still get the change on their next load.
func (h *Handler) broadcastItemEvent(ctx context.Context, session models.Session, itemID primitive.ObjectID, msgType string, payload interface{}) {
	if !session.Blind {
		h.Hub.Broadcast(session.ID.Hex(), msgType, payload)
		return
	}
	scorers, err := h.scorersOf(ctx, itemID)
	if err != nil {
		return
	}
	h.Hub.BroadcastEach(session.ID.Hex(), msgType, func(email string) interface{} {
		if scorers[email] {
			return payload
		}
		return nil
	})
}
