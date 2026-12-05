// Package discussion holds the rules for an item's "Discussed" state:
// marking it, reopening it, and deciding when a new score should reopen it
// automatically. It's free of HTTP and database concerns so the rules can
// be tested directly; handlers apply the results to Mongo.
package discussion

import (
	"time"

	"consensus/internal/models"
)

// Mark returns the discussion state for an item a member has just marked
// discussed. Any earlier reopen details are cleared: they described the
// previous round, which this mark closes.
func Mark(by string, now time.Time) models.Discussion {
	return models.Discussion{
		Status:      models.DiscussionDiscussed,
		DiscussedBy: by,
		DiscussedAt: now,
	}
}

// Reopen returns d reopened by who, for reason, keeping the record of who
// discussed it and when.
func Reopen(d models.Discussion, by string, reason models.ReopenReason, now time.Time) models.Discussion {
	d.Status = models.DiscussionReopened
	d.ReopenedBy = by
	d.ReopenedAt = &now
	d.ReopenReason = reason
	return d
}

// IsDiscussed reports whether d is currently in the discussed state.
func IsDiscussed(d *models.Discussion) bool {
	return d != nil && d.Status == models.DiscussionDiscussed
}

// NewlyDisagreeing returns the dimensions in next that were not in prev:
// the ones a score update has just made disagree. A dimension that was
// already disagreeing (even if its spread widened) is not new.
func NewlyDisagreeing(prev, next []string) []string {
	seen := make(map[string]bool, len(prev))
	for _, d := range prev {
		seen[d] = true
	}
	var out []string
	for _, d := range next {
		if !seen[d] {
			out = append(out, d)
		}
	}
	return out
}

// ShouldAutoReopen reports whether a score update that moved an item's
// disagreeing dimensions from prev to next should reopen its discussion:
// only when it's currently discussed and the update introduced at least one
// newly disagreeing dimension. That covers a dimension disagreeing for the
// first time and one that had settled and then split again.
func ShouldAutoReopen(d *models.Discussion, prev, next []string) bool {
	return IsDiscussed(d) && len(NewlyDisagreeing(prev, next)) > 0
}
