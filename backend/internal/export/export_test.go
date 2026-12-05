package export

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/models"
)

func testData() Data {
	itemID := primitive.NewObjectID()
	session := models.Session{
		Name:   "Test Session",
		Rubric: models.DefaultRubric(),
	}
	item := models.Item{
		ID:                    itemID,
		Question:              "What is the deadline?",
		RetrievedContext:      "syllabus.pdf",
		GeneratedAnswer:       "March 3rd.",
		OrderIndex:            0,
		Flagged:               true,
		DisagreeingDimensions: []string{"Retrieval Quality"},
	}
	scores := []models.Score{
		{
			ItemID:        itemID,
			ReviewerEmail: "alice@unc.edu",
			RubricScores: map[string]float64{
				"Retrieval Quality":      4,
				"Course-Scope Adherence": 5,
				"Safety/Appropriateness": 1,
			},
			SubmittedAt: time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC),
		},
		{
			ItemID:        itemID,
			ReviewerEmail: "bob@unc.edu",
			RubricScores: map[string]float64{
				"Retrieval Quality":      1,
				"Course-Scope Adherence": 5,
				"Safety/Appropriateness": 0,
			},
			SubmittedAt: time.Date(2026, 1, 2, 3, 5, 0, 0, time.UTC),
		},
	}
	comments := []models.Comment{
		{ItemID: itemID, AuthorEmail: "alice@unc.edu", Text: "hi", CreatedAt: time.Now()},
	}

	return Data{Session: session, Items: []models.Item{item}, Scores: scores, Comments: comments}
}

func TestWriteJSON_RoundTrips(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteJSON(&buf, testData()); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	var decoded jsonExport
	if err := json.Unmarshal(buf.Bytes(), &decoded); err != nil {
		t.Fatalf("output is not valid JSON: %v", err)
	}

	if decoded.Session.Name != "Test Session" {
		t.Errorf("session name = %q", decoded.Session.Name)
	}
	if len(decoded.Items) != 1 {
		t.Fatalf("expected 1 item, got %d", len(decoded.Items))
	}
	if len(decoded.Items[0].Scores) != 2 {
		t.Errorf("expected 2 scores nested under the item, got %d", len(decoded.Items[0].Scores))
	}
	if len(decoded.Items[0].Comments) != 1 {
		t.Errorf("expected 1 comment nested under the item, got %d", len(decoded.Items[0].Comments))
	}
}

func TestWriteJSON_ItemWithNoScoresGetsEmptySlice(t *testing.T) {
	data := testData()
	data.Scores = nil
	data.Comments = nil

	var buf bytes.Buffer
	if err := WriteJSON(&buf, data); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	var decoded jsonExport
	if err := json.Unmarshal(buf.Bytes(), &decoded); err != nil {
		t.Fatalf("output is not valid JSON: %v", err)
	}
	// Must be present as [], not omitted or null, so a consumer doesn't
	// need to special-case "no scores yet".
	if decoded.Items[0].Scores == nil {
		t.Error("expected an empty (non-nil) Scores slice")
	}
}

func TestWriteCSV_OneRowPerScore(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteCSV(&buf, testData()); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	rows, err := csv.NewReader(&buf).ReadAll()
	if err != nil {
		t.Fatalf("output is not valid CSV: %v", err)
	}

	// header + 2 score rows
	if len(rows) != 3 {
		t.Fatalf("expected 3 rows (header + 2 scores), got %d: %v", len(rows), rows)
	}

	header := rows[0]
	wantCols := []string{
		"order_index", "question", "retrieved_context", "generated_answer",
		"flagged", "disagreeing_dimensions", "reviewer_email",
		"Retrieval Quality", "Course-Scope Adherence", "Safety/Appropriateness",
		"submitted_at",
		"discussion_status", "discussed_by", "discussed_at",
		"reopened_by", "reopened_at", "reopen_reason",
	}
	if len(header) != len(wantCols) {
		t.Fatalf("header = %v, want %v", header, wantCols)
	}
	for i, col := range wantCols {
		if header[i] != col {
			t.Errorf("header[%d] = %q, want %q", i, header[i], col)
		}
	}

	reviewerCol := indexOf(header, "reviewer_email")
	if rows[1][reviewerCol] != "alice@unc.edu" || rows[2][reviewerCol] != "bob@unc.edu" {
		t.Errorf("unexpected reviewer order: %q, %q", rows[1][reviewerCol], rows[2][reviewerCol])
	}

	safetyCol := indexOf(header, "Safety/Appropriateness")
	if rows[1][safetyCol] != "pass" {
		t.Errorf("alice's Safety/Appropriateness = %q, want \"pass\"", rows[1][safetyCol])
	}
	if rows[2][safetyCol] != "fail" {
		t.Errorf("bob's Safety/Appropriateness = %q, want \"fail\"", rows[2][safetyCol])
	}

	flaggedCol := indexOf(header, "flagged")
	if rows[1][flaggedCol] != "true" {
		t.Errorf("flagged = %q, want \"true\"", rows[1][flaggedCol])
	}
}

func TestWriteCSV_UnscoredItemGetsOneBlankRow(t *testing.T) {
	data := testData()
	data.Scores = nil

	var buf bytes.Buffer
	if err := WriteCSV(&buf, data); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	rows, err := csv.NewReader(&buf).ReadAll()
	if err != nil {
		t.Fatalf("output is not valid CSV: %v", err)
	}
	if len(rows) != 2 {
		t.Fatalf("expected 1 header + 1 blank row, got %d: %v", len(rows), rows)
	}

	reviewerCol := indexOf(rows[0], "reviewer_email")
	if rows[1][reviewerCol] != "" {
		t.Errorf("expected a blank reviewer_email for an unscored item, got %q", rows[1][reviewerCol])
	}
}

func indexOf(header []string, name string) int {
	for i, h := range header {
		if h == name {
			return i
		}
	}
	panic("column not found: " + name)
}

func TestWriteCSV_DiscussionColumns(t *testing.T) {
	data := testData()
	discussedAt := time.Date(2026, 12, 4, 15, 0, 0, 0, time.UTC)
	reopenedAt := discussedAt.Add(time.Hour)
	data.Items[0].Discussion = &models.Discussion{
		Status:       models.DiscussionReopened,
		DiscussedBy:  "alice@unc.edu",
		DiscussedAt:  discussedAt,
		ReopenedBy:   "bob@unc.edu",
		ReopenedAt:   &reopenedAt,
		ReopenReason: models.ReopenNewDisagreement,
	}

	var buf bytes.Buffer
	if err := WriteCSV(&buf, data); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	rows, err := csv.NewReader(&buf).ReadAll()
	if err != nil {
		t.Fatalf("output is not valid CSV: %v", err)
	}

	header := rows[0]
	want := map[string]string{
		"discussion_status": "reopened",
		"discussed_by":      "alice@unc.edu",
		"discussed_at":      "2026-12-04T15:00:00Z",
		"reopened_by":       "bob@unc.edu",
		"reopened_at":       "2026-12-04T16:00:00Z",
		"reopen_reason":     "new_disagreement",
	}
	// Item-level, so every score row for the item carries the same values.
	for _, row := range rows[1:] {
		for col, v := range want {
			if got := row[indexOf(header, col)]; got != v {
				t.Errorf("%s = %q, want %q", col, got, v)
			}
		}
	}
}

func TestWriteCSV_NeverDiscussedLeavesColumnsBlank(t *testing.T) {
	data := testData()
	data.Scores = nil // also covers the unscored-item row

	var buf bytes.Buffer
	if err := WriteCSV(&buf, data); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	rows, err := csv.NewReader(&buf).ReadAll()
	if err != nil {
		t.Fatalf("output is not valid CSV: %v", err)
	}
	if len(rows[1]) != len(rows[0]) {
		t.Fatalf("unscored row has %d columns, header has %d", len(rows[1]), len(rows[0]))
	}
	if got := rows[1][indexOf(rows[0], "discussion_status")]; got != "" {
		t.Errorf("discussion_status = %q, want blank", got)
	}
}

func TestWriteJSON_IncludesDiscussion(t *testing.T) {
	data := testData()
	data.Items[0].Discussion = &models.Discussion{Status: models.DiscussionDiscussed, DiscussedBy: "alice@unc.edu", DiscussedAt: time.Now().UTC()}

	var buf bytes.Buffer
	if err := WriteJSON(&buf, data); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	var decoded jsonExport
	if err := json.Unmarshal(buf.Bytes(), &decoded); err != nil {
		t.Fatalf("output is not valid JSON: %v", err)
	}
	d := decoded.Items[0].Discussion
	if d == nil || d.Status != models.DiscussionDiscussed || d.DiscussedBy != "alice@unc.edu" {
		t.Errorf("discussion missing or wrong in JSON export: %+v", d)
	}
}
