package handlers

// Integration tests for the Discussed state. See integration_env_test.go for
// how to run them.

import (
	"bytes"
	"context"
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/models"
)

func TestDiscussion_MarkReopenAndRemark(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	if up := e.score(item, bob, 2, 4, 1); !up.Flagged {
		t.Fatalf("setup: expected a flag on %s, got %+v", dimRetrieval, up)
	}

	code, got := e.setDiscussed(item, alice, true)
	if code != http.StatusOK {
		t.Fatalf("mark discussed: status %d", code)
	}
	d := got.Discussion
	if d == nil || d.Status != models.DiscussionDiscussed || d.DiscussedBy != alice || d.DiscussedAt.IsZero() {
		t.Fatalf("mark discussed: unexpected discussion %+v", d)
	}
	if !got.Flagged || len(got.DisagreeingDimensions) != 1 || got.DisagreeingDimensions[0] != dimRetrieval {
		t.Errorf("marking discussed must leave the flag and dimensions alone: %+v", got)
	}
	if n := e.scoreCount(item); n != 2 {
		t.Errorf("marking discussed changed the scores: %d remain", n)
	}

	// Marking again is a no-op: the original who/when stands.
	if code, again := e.setDiscussed(item, bob, true); code != http.StatusOK || again.Discussion.DiscussedBy != alice {
		t.Errorf("re-marking should keep the first record, got status %d, %+v", code, again.Discussion)
	}

	code, got = e.setDiscussed(item, bob, false)
	if code != http.StatusOK {
		t.Fatalf("reopen: status %d", code)
	}
	d = got.Discussion
	if d.Status != models.DiscussionReopened || d.ReopenedBy != bob || d.ReopenReason != models.ReopenManual || d.ReopenedAt == nil {
		t.Errorf("reopen: unexpected discussion %+v", d)
	}
	if d.DiscussedBy != alice {
		t.Errorf("reopen lost who discussed it: %+v", d)
	}

	// Reopening an item that isn't discussed is a no-op.
	if code, again := e.setDiscussed(item, carol, false); code != http.StatusOK || again.Discussion.ReopenedBy != bob {
		t.Errorf("second reopen should change nothing, got status %d, %+v", code, again.Discussion)
	}

	code, got = e.setDiscussed(item, carol, true)
	d = got.Discussion
	if code != http.StatusOK || d.Status != models.DiscussionDiscussed || d.DiscussedBy != carol || d.ReopenedAt != nil || d.ReopenReason != "" {
		t.Errorf("re-mark after reopen should start a clean record, got status %d, %+v", code, d)
	}

	if persisted := e.loadItem(item).Discussion; persisted == nil || persisted.DiscussedBy != carol {
		t.Errorf("discussion not persisted: %+v", persisted)
	}
}

func TestDiscussion_UnflaggedItemCannotBeMarked(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 4, 4, 1)
	e.score(item, bob, 4, 5, 1) // agree within the threshold

	if code, _ := e.setDiscussed(item, alice, true); code != http.StatusConflict {
		t.Errorf("status = %d, want %d", code, http.StatusConflict)
	}
	if d := e.loadItem(item).Discussion; d != nil {
		t.Errorf("unflagged item gained a discussion: %+v", d)
	}
}

func TestDiscussion_AutoReopensOnNewDisagreement(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 2, 4, 1) // disagree on retrieval only
	e.setDiscussed(item, alice, true)

	// Carol splits the safety verdict: a dimension that wasn't disagreeing.
	up := e.score(item, carol, 4, 4, 0)
	if up.Discussion == nil || up.Discussion.Status != models.DiscussionReopened {
		t.Fatalf("score response should carry the reopen, got %+v", up.Discussion)
	}
	if up.Discussion.ReopenReason != models.ReopenNewDisagreement || up.Discussion.ReopenedBy != carol {
		t.Errorf("auto-reopen details wrong: %+v", up.Discussion)
	}
	if up.Discussion.DiscussedBy != alice {
		t.Errorf("auto-reopen lost who discussed it: %+v", up.Discussion)
	}
	if d := e.loadItem(item).Discussion; d == nil || d.Status != models.DiscussionReopened {
		t.Errorf("auto-reopen not persisted: %+v", d)
	}
}

func TestDiscussion_StaysDiscussedWhenOnlyTheSameDimensionMoves(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 3, 4, 1) // disagree on retrieval only
	e.setDiscussed(item, alice, true)

	// Bob widens the same retrieval gap; nothing new disagrees.
	up := e.score(item, bob, 1, 4, 1)
	if up.Discussion == nil || up.Discussion.Status != models.DiscussionDiscussed {
		t.Errorf("widening an already-discussed gap should not reopen, got %+v", up.Discussion)
	}
}

func TestDiscussion_ReopensWhenASettledGapSplitsAgain(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 2, 4, 1)
	e.setDiscussed(item, alice, true)

	// Bob comes round: the disagreement is gone, the item stays discussed.
	if up := e.score(item, bob, 5, 4, 1); up.Flagged || up.Discussion.Status != models.DiscussionDiscussed {
		t.Fatalf("settling the gap should unflag and keep it discussed, got flagged=%v %+v", up.Flagged, up.Discussion)
	}
	// Then he changes his mind again: that's a new disagreement.
	if up := e.score(item, bob, 2, 4, 1); up.Discussion.Status != models.DiscussionReopened {
		t.Errorf("a gap that reopens after settling should reopen the discussion, got %+v", up.Discussion)
	}
}

func TestDiscussion_NonMemberGets404(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 2, 4, 1)

	if code, _ := e.setDiscussed(item, outsider, true); code != http.StatusNotFound {
		t.Errorf("non-member status = %d, want %d", code, http.StatusNotFound)
	}
	if d := e.loadItem(item).Discussion; d != nil {
		t.Errorf("non-member changed the discussion: %+v", d)
	}
}

func TestDiscussion_RequiresLogin(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	req, _ := http.NewRequest(http.MethodPut, e.srv.URL+e.itemPath(item, "/discussion"), bytes.NewBufferString(`{"discussed":true}`))
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("status = %d, want %d", resp.StatusCode, http.StatusUnauthorized)
	}
}

func TestDiscussion_BadRequests(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()

	if code := e.do(http.MethodPut, e.itemPath(item, "/discussion"), alice, map[string]string{"status": "discussed"}, nil); code != http.StatusBadRequest {
		t.Errorf("missing discussed field: status = %d, want %d", code, http.StatusBadRequest)
	}

	// An item that exists, but in another session, is not found here.
	other, err := e.db.Items.InsertOne(context.Background(), models.Item{SessionID: primitive.NewObjectID(), Question: "elsewhere"})
	if err != nil {
		t.Fatal(err)
	}
	if code, _ := e.setDiscussed(other.InsertedID.(primitive.ObjectID), alice, true); code != http.StatusNotFound {
		t.Errorf("item from another session: status = %d, want %d", code, http.StatusNotFound)
	}
}
