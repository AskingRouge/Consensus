package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Score is one reviewer's set of rubric ratings for one item. RubricScores
// is keyed by rubric dimension name; scale dimensions store the numeric
// rating, pass_fail dimensions store 1 (pass) or 0 (fail).
//
// In a blind session, another reviewer's score on an item the caller
// hasn't scored yet goes out with Hidden set and RubricScores removed:
// who scored and when, but not what they gave.
type Score struct {
	ID            primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	ItemID        primitive.ObjectID `bson:"item_id" json:"item_id"`
	SessionID     primitive.ObjectID `bson:"session_id" json:"session_id"`
	ReviewerEmail string             `bson:"reviewer_email" json:"reviewer_email"`
	RubricScores  map[string]float64 `bson:"rubric_scores" json:"rubric_scores,omitempty"`
	SubmittedAt   time.Time          `bson:"submitted_at" json:"submitted_at"`
	// Hidden is never stored; see the type comment.
	Hidden bool `bson:"-" json:"hidden,omitempty"`
}

// ScoreInput is the shape accepted from the client when submitting a score.
type ScoreInput struct {
	RubricScores map[string]float64 `json:"rubric_scores"`
}
