// Package blind decides what a member may see of a blind session. A
// member sees an item's results (every reviewer's scores, the
// disagreement flag, the discussion state, and the comments) only once
// they have scored that item themselves. Before that they see who has
// scored and when, but not what anyone gave.
//
// The functions here are pure: the handlers load the data, ask this
// package what the caller may see, and send only that. Nothing is
// redacted in the browser.
package blind

import (
	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/models"
)

// ItemSet is a set of item IDs.
type ItemSet map[primitive.ObjectID]bool

// ScoredBy returns the items email has scored, out of scores.
func ScoredBy(scores []models.Score, email string) ItemSet {
	out := ItemSet{}
	for _, s := range scores {
		if s.ReviewerEmail == email {
			out[s.ItemID] = true
		}
	}
	return out
}

// CanSee reports whether a member who has scored the items in scored may
// see itemID's results in session.
func CanSee(session models.Session, scored ItemSet, itemID primitive.ObjectID) bool {
	return !session.Blind || scored[itemID]
}

// Item returns item as the caller may see it: unchanged, or with its
// results cleared and ResultsHidden set.
func Item(session models.Session, scored ItemSet, item models.Item) models.Item {
	if CanSee(session, scored, item.ID) {
		return item
	}
	item.Flagged = false
	item.DisagreeingDimensions = nil
	item.Discussion = nil
	item.ResultsHidden = true
	return item
}

// Items applies Item to every item.
func Items(session models.Session, scored ItemSet, items []models.Item) []models.Item {
	out := make([]models.Item, len(items))
	for i, item := range items {
		out[i] = Item(session, scored, item)
	}
	return out
}

// Score returns score as the caller may see it. The caller's own score is
// always visible; anyone else's on an item the caller hasn't scored is
// reduced to who scored and when.
func Score(session models.Session, scored ItemSet, viewer string, score models.Score) models.Score {
	if score.ReviewerEmail == viewer || CanSee(session, scored, score.ItemID) {
		return score
	}
	score.RubricScores = nil
	score.Hidden = true
	return score
}

// Scores applies Score to every score.
func Scores(session models.Session, scored ItemSet, viewer string, scores []models.Score) []models.Score {
	out := make([]models.Score, len(scores))
	for i, s := range scores {
		out[i] = Score(session, scored, viewer, s)
	}
	return out
}

// Comments drops comments on items whose results the caller can't see
// yet. In a blind session a member can only comment on an item after
// scoring it, so this never hides the caller's own comments.
func Comments(session models.Session, scored ItemSet, comments []models.Comment) []models.Comment {
	if !session.Blind {
		return comments
	}
	out := []models.Comment{}
	for _, c := range comments {
		if scored[c.ItemID] {
			out = append(out, c)
		}
	}
	return out
}

// Unscored counts the items email hasn't scored yet. In a blind session
// export waits until this is zero, since the export holds every result.
func Unscored(items []models.Item, scored ItemSet) int {
	n := 0
	for _, item := range items {
		if !scored[item.ID] {
			n++
		}
	}
	return n
}
