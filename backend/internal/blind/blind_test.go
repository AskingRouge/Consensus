package blind

import (
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/models"
)

var (
	itemA = primitive.NewObjectID()
	itemB = primitive.NewObjectID()

	open   = models.Session{Blind: false}
	sealed = models.Session{Blind: true}
)

func flaggedItem(id primitive.ObjectID) models.Item {
	return models.Item{
		ID:                    id,
		Question:              "q",
		Flagged:               true,
		DisagreeingDimensions: []string{"Safety"},
		Discussion:            &models.Discussion{Status: models.DiscussionDiscussed, DiscussedBy: "bob@lab.test", DiscussedAt: time.Now()},
	}
}

func score(item primitive.ObjectID, who string, v float64) models.Score {
	return models.Score{ItemID: item, ReviewerEmail: who, RubricScores: map[string]float64{"Safety": v}}
}

func TestScoredBy(t *testing.T) {
	scores := []models.Score{score(itemA, "me", 1), score(itemB, "bob", 0)}
	got := ScoredBy(scores, "me")
	if !got[itemA] || got[itemB] || len(got) != 1 {
		t.Fatalf("ScoredBy = %v, want only itemA", got)
	}
}

func TestItem_OpenSessionUnchanged(t *testing.T) {
	got := Item(open, ItemSet{}, flaggedItem(itemA))
	if !got.Flagged || got.Discussion == nil || got.ResultsHidden {
		t.Fatalf("open session should show everything, got %+v", got)
	}
}

func TestItem_BlindHidesUntilScored(t *testing.T) {
	got := Item(sealed, ItemSet{}, flaggedItem(itemA))
	if got.Flagged || got.DisagreeingDimensions != nil || got.Discussion != nil || !got.ResultsHidden {
		t.Fatalf("blind, unscored: results should be hidden, got %+v", got)
	}
	if got.Question != "q" || got.ID != itemA {
		t.Fatalf("blind should keep the item's content, got %+v", got)
	}

	shown := Item(sealed, ItemSet{itemA: true}, flaggedItem(itemA))
	if !shown.Flagged || shown.Discussion == nil || shown.ResultsHidden {
		t.Fatalf("blind, scored: results should show, got %+v", shown)
	}
}

func TestItems_DoesNotModifyInput(t *testing.T) {
	in := []models.Item{flaggedItem(itemA)}
	_ = Items(sealed, ItemSet{}, in)
	if !in[0].Flagged || in[0].Discussion == nil {
		t.Fatal("Items changed its input slice")
	}
}

func TestScore(t *testing.T) {
	bobs := score(itemA, "bob", 0)

	if got := Score(open, ItemSet{}, "me", bobs); got.Hidden || got.RubricScores == nil {
		t.Fatalf("open session should show bob's score, got %+v", got)
	}

	got := Score(sealed, ItemSet{}, "me", bobs)
	if !got.Hidden || got.RubricScores != nil {
		t.Fatalf("blind, unscored: bob's values should be hidden, got %+v", got)
	}
	if got.ReviewerEmail != "bob" || got.ItemID != itemA {
		t.Fatalf("hidden score should still say who scored which item, got %+v", got)
	}

	if got := Score(sealed, ItemSet{itemA: true}, "me", bobs); got.Hidden || got.RubricScores == nil {
		t.Fatalf("blind, scored: bob's score should show, got %+v", got)
	}

	mine := score(itemB, "me", 1)
	if got := Score(sealed, ItemSet{}, "me", mine); got.Hidden || got.RubricScores == nil {
		t.Fatalf("your own score is always visible, got %+v", got)
	}
}

func TestScores_DoesNotModifyInput(t *testing.T) {
	in := []models.Score{score(itemA, "bob", 0)}
	_ = Scores(sealed, ItemSet{}, "me", in)
	if in[0].RubricScores == nil || in[0].Hidden {
		t.Fatal("Scores changed its input slice")
	}
}

func TestComments(t *testing.T) {
	comments := []models.Comment{{ItemID: itemA, Text: "a"}, {ItemID: itemB, Text: "b"}}

	if got := Comments(open, ItemSet{}, comments); len(got) != 2 {
		t.Fatalf("open session should show all comments, got %d", len(got))
	}
	got := Comments(sealed, ItemSet{itemB: true}, comments)
	if len(got) != 1 || got[0].Text != "b" {
		t.Fatalf("blind should show only comments on scored items, got %+v", got)
	}
	if got := Comments(sealed, ItemSet{}, comments); got == nil || len(got) != 0 {
		t.Fatalf("blind with nothing scored should be an empty, non-nil list, got %#v", got)
	}
}

func TestUnscored(t *testing.T) {
	items := []models.Item{{ID: itemA}, {ID: itemB}}
	if n := Unscored(items, ItemSet{itemA: true}); n != 1 {
		t.Fatalf("Unscored = %d, want 1", n)
	}
	if n := Unscored(nil, ItemSet{}); n != 0 {
		t.Fatalf("Unscored(no items) = %d, want 0", n)
	}
}
