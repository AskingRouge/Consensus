package handlers

// Integration tests for blind scoring. See integration_env_test.go for how
// to run them.

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/auth"
	"consensus/internal/models"
)

func (e *testEnv) path(suffix string) string {
	return "/api/sessions/" + e.session.Hex() + suffix
}

// makeBlind turns the test session blind through the API, as its creator.
func (e *testEnv) makeBlind() {
	e.t.Helper()
	var s models.Session
	if code := e.do(http.MethodPut, e.path("/blind"), alice, map[string]bool{"blind": true}, &s); code != http.StatusOK || !s.Blind {
		e.t.Fatalf("make blind: status %d, %+v", code, s)
	}
}

// getJSON fetches path as email and returns the raw decoded JSON, so tests
// can check which keys were actually sent, not just what a Go struct keeps.
func (e *testEnv) getJSON(path, email string) interface{} {
	e.t.Helper()
	var out interface{}
	if code := e.do(http.MethodGet, path, email, nil, &out); code != http.StatusOK {
		e.t.Fatalf("GET %s as %s: status %d", path, email, code)
	}
	return out
}

func (e *testEnv) items(email string) []models.Item {
	e.t.Helper()
	var out []models.Item
	if code := e.do(http.MethodGet, e.path("/items"), email, nil, &out); code != http.StatusOK {
		e.t.Fatalf("list items as %s: status %d", email, code)
	}
	return out
}

func (e *testEnv) comments(email string) []models.Comment {
	e.t.Helper()
	var out []models.Comment
	if code := e.do(http.MethodGet, e.path("/comments"), email, nil, &out); code != http.StatusOK {
		e.t.Fatalf("list comments as %s: status %d", email, code)
	}
	return out
}

func (e *testEnv) comment(itemID primitive.ObjectID, email, text string) int {
	e.t.Helper()
	return e.do(http.MethodPost, e.itemPath(itemID, "/comments"), email, map[string]string{"text": text}, nil)
}

// scoresFor returns the scores list as email receives it, as raw JSON
// objects keyed by reviewer.
func (e *testEnv) scoresFor(email string) map[string]map[string]interface{} {
	e.t.Helper()
	out := map[string]map[string]interface{}{}
	for _, raw := range e.getJSON(e.path("/scores"), email).([]interface{}) {
		s := raw.(map[string]interface{})
		out[s["reviewer_email"].(string)] = s
	}
	return out
}

// --- WebSocket helpers ---

type wsMsg struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

func (e *testEnv) dial(email string) *websocket.Conn {
	e.t.Helper()
	url := "ws" + strings.TrimPrefix(e.srv.URL, "http") + "/ws/sessions/" + e.session.Hex()
	header := http.Header{}
	header.Set("Cookie", auth.CookieName+"="+e.cookies[email])
	conn, _, err := websocket.DefaultDialer.Dial(url, header)
	if err != nil {
		e.t.Fatalf("dial ws as %s: %v", email, err)
	}
	e.t.Cleanup(func() { conn.Close() })
	return conn
}

// next returns the next non-presence message, or ok=false if none arrives
// within wait.
func next(t *testing.T, conn *websocket.Conn, wait time.Duration) (wsMsg, bool) {
	t.Helper()
	deadline := time.Now().Add(wait)
	for {
		conn.SetReadDeadline(deadline)
		_, data, err := conn.ReadMessage()
		if err != nil {
			return wsMsg{}, false
		}
		var m wsMsg
		if err := json.Unmarshal(data, &m); err != nil {
			t.Fatalf("bad ws message %s: %v", data, err)
		}
		if m.Type != "presence" {
			return m, true
		}
	}
}

func mustNext(t *testing.T, conn *websocket.Conn, wantType string) map[string]interface{} {
	t.Helper()
	m, ok := next(t, conn, 2*time.Second)
	if !ok {
		t.Fatalf("expected a %s message, got none", wantType)
	}
	if m.Type != wantType {
		t.Fatalf("got a %s message, want %s: %s", m.Type, wantType, m.Payload)
	}
	var p map[string]interface{}
	if err := json.Unmarshal(m.Payload, &p); err != nil {
		t.Fatal(err)
	}
	return p
}

func expectNothing(t *testing.T, conn *websocket.Conn, why string) {
	t.Helper()
	if m, ok := next(t, conn, 300*time.Millisecond); ok {
		t.Fatalf("%s: got an unexpected %s message: %s", why, m.Type, m.Payload)
	}
}

// --- Tests ---

func TestBlind_HidesResultsUntilYouScore(t *testing.T) {
	e := newTestEnv(t)
	e.makeBlind()
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 2, 4, 1) // retrieval gap of 3: flagged
	if code := e.comment(item, alice, "I read the context differently"); code != http.StatusCreated {
		t.Fatalf("alice comment: status %d", code)
	}
	if code, _ := e.setDiscussed(item, alice, true); code != http.StatusOK {
		t.Fatalf("alice mark discussed: status %d", code)
	}

	// Carol hasn't scored: no flag, no discussion, no values, no comments.
	got := e.items(carol)[0]
	if got.Flagged || got.DisagreeingDimensions != nil || got.Discussion != nil || !got.ResultsHidden {
		t.Errorf("carol's item should have its results hidden, got %+v", got)
	}
	if got.Question == "" {
		t.Error("carol should still see the item itself")
	}
	scores := e.scoresFor(carol)
	if len(scores) != 2 {
		t.Fatalf("carol should see that 2 reviewers scored, got %d", len(scores))
	}
	for who, s := range scores {
		if _, leaked := s["rubric_scores"]; leaked {
			t.Errorf("carol was sent %s's rubric_scores: %v", who, s)
		}
		if s["hidden"] != true {
			t.Errorf("%s's score should be marked hidden for carol: %v", who, s)
		}
	}
	if c := e.comments(carol); len(c) != 0 {
		t.Errorf("carol should see no comments yet, got %d", len(c))
	}

	// ...and can't act on what she can't see.
	if code := e.comment(item, carol, "first!"); code != http.StatusConflict {
		t.Errorf("carol commenting before scoring: status %d, want 409", code)
	}
	if code, _ := e.setDiscussed(item, carol, false); code != http.StatusConflict {
		t.Errorf("carol reopening before scoring: status %d, want 409", code)
	}

	// Bob has scored, so he sees it all.
	if b := e.items(bob)[0]; !b.Flagged || b.Discussion == nil || b.ResultsHidden {
		t.Errorf("bob should see the flag and discussion, got %+v", b)
	}
	if s := e.scoresFor(bob)[alice]; s["rubric_scores"] == nil {
		t.Errorf("bob should see alice's values, got %v", s)
	}
	if c := e.comments(bob); len(c) != 1 {
		t.Errorf("bob should see alice's comment, got %d", len(c))
	}

	// Once carol scores, everything opens up for her too.
	up := e.score(item, carol, 3, 4, 1)
	if !up.Flagged || up.Discussion == nil {
		t.Errorf("carol's own submit response should carry the full result, got %+v", up)
	}
	got = e.items(carol)[0]
	if !got.Flagged || got.Discussion == nil || got.ResultsHidden {
		t.Errorf("after scoring, carol should see the flag and discussion, got %+v", got)
	}
	for who, s := range e.scoresFor(carol) {
		if s["rubric_scores"] == nil || s["hidden"] != nil {
			t.Errorf("after scoring, carol should see %s's values, got %v", who, s)
		}
	}
	if c := e.comments(carol); len(c) != 1 {
		t.Errorf("after scoring, carol should see the comment, got %d", len(c))
	}
}

func TestBlind_YourOwnScoreIsAlwaysVisible(t *testing.T) {
	e := newTestEnv(t)
	e.makeBlind()
	a, b := e.addItem(), e.addItem()
	e.score(a, carol, 4, 4, 1)
	e.score(b, bob, 1, 1, 0)

	scores := e.getJSON(e.path("/scores"), carol).([]interface{})
	for _, raw := range scores {
		s := raw.(map[string]interface{})
		mine := s["reviewer_email"] == carol
		if mine && s["rubric_scores"] == nil {
			t.Errorf("carol should see her own score: %v", s)
		}
		if !mine && s["rubric_scores"] != nil {
			t.Errorf("carol should not see bob's score on an item she hasn't scored: %v", s)
		}
	}
}

func TestBlind_LiveUpdatesGoOnlyToThoseWhoScored(t *testing.T) {
	e := newTestEnv(t)
	e.makeBlind()
	item := e.addItem()
	e.score(item, bob, 2, 4, 1)

	bobWS, carolWS := e.dial(bob), e.dial(carol)

	e.score(item, alice, 5, 4, 1) // flags retrieval

	full := mustNext(t, bobWS, "score_update")
	if full["flagged"] != true || full["hidden"] != nil {
		t.Errorf("bob (scored) should get the full update, got %v", full)
	}
	if rs := full["score"].(map[string]interface{})["rubric_scores"]; rs == nil {
		t.Errorf("bob should get alice's values, got %v", full)
	}

	hidden := mustNext(t, carolWS, "score_update")
	if hidden["hidden"] != true || hidden["flagged"] != nil || hidden["disagreeing_dimensions"] != nil {
		t.Errorf("carol (unscored) should get only a hidden update, got %v", hidden)
	}
	score := hidden["score"].(map[string]interface{})
	if score["rubric_scores"] != nil || score["reviewer_email"] != alice {
		t.Errorf("carol's update should say alice scored, without values, got %v", score)
	}

	if code := e.comment(item, alice, "context says no"); code != http.StatusCreated {
		t.Fatalf("comment: status %d", code)
	}
	mustNext(t, bobWS, "comment")
	expectNothing(t, carolWS, "comment on an item carol hasn't scored")

	if code, _ := e.setDiscussed(item, bob, true); code != http.StatusOK {
		t.Fatalf("mark discussed: status %d", code)
	}
	mustNext(t, bobWS, "item_update")
	expectNothing(t, carolWS, "discussion change on an item carol hasn't scored")
}

func TestBlind_OpenSessionShowsEverything(t *testing.T) {
	e := newTestEnv(t)
	item := e.addItem()
	e.score(item, alice, 5, 4, 1)
	e.score(item, bob, 2, 4, 1)
	carolWS := e.dial(carol)
	e.score(item, bob, 1, 4, 1)

	if got := e.items(carol)[0]; !got.Flagged || got.ResultsHidden {
		t.Errorf("open session: carol should see the flag, got %+v", got)
	}
	if s := e.scoresFor(carol)[alice]; s["rubric_scores"] == nil {
		t.Errorf("open session: carol should see alice's values, got %v", s)
	}
	if up := mustNext(t, carolWS, "score_update"); up["flagged"] != true {
		t.Errorf("open session: carol should get the full live update, got %v", up)
	}
	if code := e.comment(item, carol, "hm"); code != http.StatusCreated {
		t.Errorf("open session: carol can comment without scoring, got %d", code)
	}
}

func TestBlind_Toggle(t *testing.T) {
	e := newTestEnv(t)
	put := func(email string, blind bool) (int, models.Session) {
		var s models.Session
		code := e.do(http.MethodPut, e.path("/blind"), email, map[string]bool{"blind": blind}, &s)
		return code, s
	}

	if code, _ := put(bob, true); code != http.StatusForbidden {
		t.Errorf("non-creator member: status %d, want 403", code)
	}
	if code, _ := put(outsider, true); code != http.StatusNotFound {
		t.Errorf("non-member: status %d, want 404", code)
	}
	if code := e.do(http.MethodPut, e.path("/blind"), alice, map[string]string{"blind": "yes"}, nil); code != http.StatusBadRequest {
		t.Errorf("bad body: status %d, want 400", code)
	}

	bobWS := e.dial(bob)
	code, s := put(alice, true)
	if code != http.StatusOK || !s.Blind {
		t.Fatalf("creator turning blind on: status %d, %+v", code, s)
	}
	if up := mustNext(t, bobWS, "session_update"); up["blind"] != true {
		t.Errorf("members should be told the session changed, got %v", up)
	}
	if code, s := put(alice, false); code != http.StatusOK || s.Blind {
		t.Fatalf("creator turning blind off before scoring: status %d, %+v", code, s)
	}

	e.score(e.addItem(), bob, 3, 3, 1)

	var stored models.Session
	if err := e.db.Sessions.FindOne(context.Background(), bson.M{"_id": e.session}).Decode(&stored); err != nil {
		t.Fatal(err)
	}
	if stored.ScoringStartedAt == nil {
		t.Fatal("the first score should record scoring_started_at")
	}
	if code, _ := put(alice, true); code != http.StatusConflict {
		t.Errorf("toggling after scoring started: status %d, want 409", code)
	}
	if code, s := put(alice, false); code != http.StatusOK || s.Blind {
		t.Errorf("asking for the current value is a harmless no-op: status %d, %+v", code, s)
	}
}

func TestBlind_ToggleLockedForSessionsScoredBeforeTheLockExisted(t *testing.T) {
	e := newTestEnv(t)
	// A score written directly, as an older server would have, without
	// setting scoring_started_at on the session.
	if _, err := e.db.Scores.InsertOne(context.Background(), models.Score{
		ItemID: e.addItem(), SessionID: e.session, ReviewerEmail: bob,
		RubricScores: map[string]float64{dimRetrieval: 3, dimScope: 3, dimSafety: 1},
	}); err != nil {
		t.Fatal(err)
	}
	var s models.Session
	if code := e.do(http.MethodPut, e.path("/blind"), alice, map[string]bool{"blind": true}, &s); code != http.StatusConflict {
		t.Errorf("status %d, want 409", code)
	}
}

func TestBlind_ExportWaitsUntilYouHaveScoredEverything(t *testing.T) {
	e := newTestEnv(t)
	e.makeBlind()
	a, b := e.addItem(), e.addItem()
	e.score(a, alice, 4, 4, 1)
	e.score(b, alice, 4, 4, 1)
	e.score(a, bob, 2, 4, 1)

	if code := e.do(http.MethodGet, e.path("/export?format=csv"), bob, nil, nil); code != http.StatusConflict {
		t.Errorf("bob (1 of 2 scored): status %d, want 409", code)
	}
	if code := e.do(http.MethodGet, e.path("/export?format=csv"), alice, nil, nil); code != http.StatusOK {
		t.Errorf("alice (all scored): status %d, want 200", code)
	}

	e.score(b, bob, 4, 4, 1)
	if code := e.do(http.MethodGet, e.path("/export?format=json"), bob, nil, nil); code != http.StatusOK {
		t.Errorf("bob after scoring everything: status %d, want 200", code)
	}
}

func TestCreateSession_Options(t *testing.T) {
	e := newTestEnv(t)

	var s models.Session
	code := e.do(http.MethodPost, "/api/sessions", carol, map[string]interface{}{
		"name": "Tone study",
		"rubric": []map[string]interface{}{
			{"name": " Helpfulness ", "type": "scale", "scale_max": 10},
			{"name": "Cites source", "type": "pass_fail"},
		},
		"disagreement_threshold": 3,
		"blind":                  true,
	}, &s)
	if code != http.StatusCreated {
		t.Fatalf("create: status %d", code)
	}
	if !s.Blind || s.DisagreementThreshold != 3 || len(s.Rubric) != 2 || s.Rubric[0].Name != "Helpfulness" || s.Rubric[0].ScaleMax != 10 {
		t.Errorf("create should keep the options, got %+v", s)
	}
	if s.CreatedBy != carol || len(s.Members) != 1 || s.Members[0] != carol {
		t.Errorf("creator should be the only member, got %+v", s)
	}

	var plain models.Session
	if code := e.do(http.MethodPost, "/api/sessions", carol, map[string]string{"name": "Defaults"}, &plain); code != http.StatusCreated {
		t.Fatalf("create with defaults: status %d", code)
	}
	if !plain.Blind || len(plain.Rubric) != 3 || plain.DisagreementThreshold != models.DefaultDisagreementThreshold {
		t.Errorf("defaults: got %+v", plain)
	}

	var open models.Session
	if code := e.do(http.MethodPost, "/api/sessions", carol, map[string]interface{}{"name": "Open", "blind": false}, &open); code != http.StatusCreated {
		t.Fatalf("create with blind off: status %d", code)
	}
	if open.Blind {
		t.Errorf(`"blind": false should create an open session, got %+v`, open)
	}

	bad := map[string]map[string]interface{}{
		"zero threshold": {"name": "x", "disagreement_threshold": 0},
		"duplicate dims": {"name": "x", "rubric": []map[string]interface{}{
			{"name": "Tone", "type": "scale", "scale_max": 5},
			{"name": "tone", "type": "pass_fail"},
		}},
		"scale of one": {"name": "x", "rubric": []map[string]interface{}{{"name": "Tone", "type": "scale", "scale_max": 1}}},
	}
	for name, body := range bad {
		if code := e.do(http.MethodPost, "/api/sessions", carol, body, nil); code != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", name, code)
		}
	}
}
