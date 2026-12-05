package discussion

import (
	"reflect"
	"testing"
	"time"

	"consensus/internal/models"
)

var (
	t0 = time.Date(2026, 12, 4, 15, 0, 0, 0, time.UTC)
	t1 = t0.Add(time.Hour)
)

func TestMark_RecordsWhoAndWhen(t *testing.T) {
	d := Mark("priya@lab.test", t0)
	if d.Status != models.DiscussionDiscussed || d.DiscussedBy != "priya@lab.test" || !d.DiscussedAt.Equal(t0) {
		t.Fatalf("unexpected discussion: %+v", d)
	}
	if d.ReopenedBy != "" || d.ReopenedAt != nil || d.ReopenReason != "" {
		t.Errorf("a fresh mark should carry no reopen details: %+v", d)
	}
}

func TestReopen_KeepsDiscussionRecord(t *testing.T) {
	d := Reopen(Mark("priya@lab.test", t0), "marcus@lab.test", models.ReopenManual, t1)

	if d.Status != models.DiscussionReopened {
		t.Errorf("status = %q, want reopened", d.Status)
	}
	if d.DiscussedBy != "priya@lab.test" || !d.DiscussedAt.Equal(t0) {
		t.Errorf("reopen lost who discussed it and when: %+v", d)
	}
	if d.ReopenedBy != "marcus@lab.test" || d.ReopenedAt == nil || !d.ReopenedAt.Equal(t1) || d.ReopenReason != models.ReopenManual {
		t.Errorf("reopen details wrong: %+v", d)
	}
}

func TestMark_AfterReopenStartsCleanRecord(t *testing.T) {
	// Handlers replace the whole discussion subdocument with Mark's
	// result, so re-marking a reopened item must not carry reopen fields.
	d := Mark("jordan@lab.test", t1.Add(time.Minute))
	if d.Status != models.DiscussionDiscussed || d.DiscussedBy != "jordan@lab.test" || d.ReopenedAt != nil || d.ReopenReason != "" {
		t.Errorf("re-marking should start a clean discussed record: %+v", d)
	}
}

func TestIsDiscussed(t *testing.T) {
	marked := Mark("a", t0)
	reopened := Reopen(marked, "b", models.ReopenManual, t1)
	cases := []struct {
		name string
		d    *models.Discussion
		want bool
	}{
		{"never marked", nil, false},
		{"discussed", &marked, true},
		{"reopened", &reopened, false},
	}
	for _, c := range cases {
		if got := IsDiscussed(c.d); got != c.want {
			t.Errorf("%s: IsDiscussed = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestNewlyDisagreeing(t *testing.T) {
	cases := []struct {
		name       string
		prev, next []string
		want       []string
	}{
		{"nothing before or after", nil, nil, nil},
		{"same dimension still disagreeing", []string{"Scope"}, []string{"Scope"}, nil},
		{"disagreement resolved", []string{"Scope"}, nil, nil},
		{"new dimension joins", []string{"Scope"}, []string{"Scope", "Safety"}, []string{"Safety"}},
		{"first disagreement", nil, []string{"Retrieval"}, []string{"Retrieval"}},
		{"one resolves, another starts", []string{"Scope"}, []string{"Safety"}, []string{"Safety"}},
	}
	for _, c := range cases {
		if got := NewlyDisagreeing(c.prev, c.next); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
	}
}

func TestShouldAutoReopen(t *testing.T) {
	marked := Mark("a", t0)
	reopened := Reopen(marked, "b", models.ReopenManual, t1)

	cases := []struct {
		name       string
		d          *models.Discussion
		prev, next []string
		want       bool
	}{
		{"discussed, new dimension disagrees", &marked, []string{"Scope"}, []string{"Scope", "Safety"}, true},
		{"discussed, same dimension only (spread may have widened)", &marked, []string{"Scope"}, []string{"Scope"}, false},
		{"discussed, disagreement resolved", &marked, []string{"Scope"}, nil, false},
		{"discussed, settled dimension splits again", &marked, nil, []string{"Scope"}, true},
		{"never discussed", nil, nil, []string{"Scope"}, false},
		{"already reopened", &reopened, nil, []string{"Scope"}, false},
	}
	for _, c := range cases {
		if got := ShouldAutoReopen(c.d, c.prev, c.next); got != c.want {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
	}
}
