package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Item is a single LLM output to be reviewed: a question, the context that
// was retrieved for it, and the model's generated answer.
//
// Flagged and DisagreeingDimensions are derived data, recomputed by
// internal/scoring.Detect every time a score is submitted for this item
// (see handlers.SubmitScore) — they're stored rather than computed on
// every read so listing a session's items doesn't require an extra query
// per item just to know which ones need discussion.
//
// Discussion is human-entered state, not derived: it records that the team
// talked a flagged item through. It never changes Flagged,
// DisagreeingDimensions, or any score, so the export always shows the real
// spread alongside whether (and by whom) it was discussed. Nil means the
// item has never been marked discussed.
type Item struct {
	ID                    primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	SessionID             primitive.ObjectID `bson:"session_id" json:"session_id"`
	Question              string             `bson:"question" json:"question"`
	RetrievedContext      string             `bson:"retrieved_context" json:"retrieved_context"`
	GeneratedAnswer       string             `bson:"generated_answer" json:"generated_answer"`
	OrderIndex            int                `bson:"order_index" json:"order_index"`
	Flagged               bool               `bson:"flagged" json:"flagged"`
	DisagreeingDimensions []string           `bson:"disagreeing_dimensions,omitempty" json:"disagreeing_dimensions,omitempty"`
	Discussion            *Discussion        `bson:"discussion,omitempty" json:"discussion,omitempty"`

	// ResultsHidden is never stored. It is set on the way out, in a blind
	// session, when the caller hasn't scored this item yet: Flagged,
	// DisagreeingDimensions and Discussion have been cleared, so a false
	// Flagged means "not shown to you", not "reviewers agree".
	ResultsHidden bool `bson:"-" json:"results_hidden,omitempty"`
}

// DiscussionStatus is where an item's discussion stands.
type DiscussionStatus string

const (
	// DiscussionDiscussed: a member marked the item's disagreement as
	// talked through.
	DiscussionDiscussed DiscussionStatus = "discussed"
	// DiscussionReopened: the item was discussed, then reopened, either
	// by a member or automatically by a new disagreement.
	DiscussionReopened DiscussionStatus = "reopened"
)

// ReopenReason says why a discussed item was reopened.
type ReopenReason string

const (
	// ReopenManual: a member reopened it.
	ReopenManual ReopenReason = "manual"
	// ReopenNewDisagreement: a later score made a dimension disagree that
	// wasn't disagreeing before that score landed.
	ReopenNewDisagreement ReopenReason = "new_disagreement"
)

// Discussion records who marked an item discussed and when, plus the most
// recent reopen, if any. DiscussedBy/DiscussedAt are kept after a reopen
// so the record of the earlier discussion isn't lost.
type Discussion struct {
	Status      DiscussionStatus `bson:"status" json:"status"`
	DiscussedBy string           `bson:"discussed_by" json:"discussed_by"`
	DiscussedAt time.Time        `bson:"discussed_at" json:"discussed_at"`
	// ReopenedBy is the member who reopened it, or, for an automatic
	// reopen, the reviewer whose score introduced the new disagreement.
	ReopenedBy   string       `bson:"reopened_by,omitempty" json:"reopened_by,omitempty"`
	ReopenedAt   *time.Time   `bson:"reopened_at,omitempty" json:"reopened_at,omitempty"`
	ReopenReason ReopenReason `bson:"reopen_reason,omitempty" json:"reopen_reason,omitempty"`
}

// ItemInput is the shape accepted from an uploaded JSON/CSV batch, before a
// session ID and order index have been assigned.
type ItemInput struct {
	Question         string `json:"question"`
	RetrievedContext string `json:"retrieved_context"`
	GeneratedAnswer  string `json:"generated_answer"`
}
