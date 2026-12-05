package handlers

// Shared harness for the MongoDB integration tests (Discussed state, blind
// scoring). They drive the real router (auth cookie, membership
// middleware, handlers, the WebSocket endpoint) against a real MongoDB,
// each test in its own throwaway database that is dropped afterwards.
//
// They need a running MongoDB and are skipped without one:
//
//	docker compose up -d mongo
//	CONSENSUS_TEST_MONGODB_URI=mongodb://localhost:27017 go test ./internal/handlers/

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"consensus/internal/auth"
	"consensus/internal/db"
	"consensus/internal/models"
	"consensus/internal/ws"
)

const (
	alice    = "alice@lab.test"
	bob      = "bob@lab.test"
	carol    = "carol@lab.test"
	dana     = "dana@lab.test" // on the team, not in the session until invited
	outsider = "outsider@lab.test"

	dimRetrieval = "Retrieval Quality"
	dimScope     = "Course-Scope Adherence"
	dimSafety    = "Safety/Appropriateness"
)

type testEnv struct {
	t       *testing.T
	db      *db.DB
	srv     *httptest.Server
	store   *auth.Store
	cookies map[string]string
	session primitive.ObjectID
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()
	uri := os.Getenv("CONSENSUS_TEST_MONGODB_URI")
	if uri == "" {
		t.Skip("CONSENSUS_TEST_MONGODB_URI not set; skipping MongoDB integration test")
	}

	suffix := make([]byte, 6)
	if _, err := rand.Read(suffix); err != nil {
		t.Fatal(err)
	}
	database, err := db.Connect(uri, "consensus_test_"+hex.EncodeToString(suffix))
	if err != nil {
		t.Fatalf("connect to test MongoDB: %v", err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = database.Database.Drop(ctx)
		_ = database.Disconnect(ctx)
	})

	store := auth.NewStore(database.AuthSessions, "integration-test-secret")
	hub := ws.NewHub()
	h := New(database, store, hub, []string{alice, bob, carol, dana, outsider}, false)
	r := chi.NewRouter()
	h.Routes(r)
	r.Route("/ws", func(r chi.Router) {
		r.Use(auth.RequireAuth(store))
		r.Get("/sessions/{sessionID}", ws.NewHandler(hub, database, "").ServeSession)
	})
	srv := httptest.NewServer(r)
	t.Cleanup(srv.Close)

	env := &testEnv{t: t, db: database, srv: srv, store: store, cookies: map[string]string{}}

	ctx := context.Background()
	for _, email := range []string{alice, bob, carol, outsider} {
		cookie, err := store.Create(ctx, email)
		if err != nil {
			t.Fatalf("create login session: %v", err)
		}
		env.cookies[email] = cookie
	}

	res, err := database.Sessions.InsertOne(ctx, models.Session{
		Name:                  "Integration",
		CreatedAt:             time.Now().UTC(),
		CreatedBy:             alice,
		Rubric:                models.DefaultRubric(),
		DisagreementThreshold: models.DefaultDisagreementThreshold,
		Members:               []string{alice, bob, carol},
	})
	if err != nil {
		t.Fatalf("insert session: %v", err)
	}
	env.session = res.InsertedID.(primitive.ObjectID)
	return env
}

func (e *testEnv) addItem() primitive.ObjectID {
	e.t.Helper()
	res, err := e.db.Items.InsertOne(context.Background(), models.Item{
		SessionID:        e.session,
		Question:         "Is the midterm open book?",
		RetrievedContext: "exam_policies.pdf p.1",
		GeneratedAnswer:  "Yes.",
	})
	if err != nil {
		e.t.Fatalf("insert item: %v", err)
	}
	return res.InsertedID.(primitive.ObjectID)
}

// do sends a request as email and decodes a JSON response into out (when
// non-nil), returning the status code.
func (e *testEnv) do(method, path, email string, body, out interface{}) int {
	e.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			e.t.Fatal(err)
		}
	}
	req, err := http.NewRequest(method, e.srv.URL+path, &buf)
	if err != nil {
		e.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(&http.Cookie{Name: auth.CookieName, Value: e.cookies[email]})

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer resp.Body.Close()
	if out != nil && resp.StatusCode < 300 {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			e.t.Fatalf("decode %s %s response: %v", method, path, err)
		}
	}
	return resp.StatusCode
}

func (e *testEnv) itemPath(itemID primitive.ObjectID, suffix string) string {
	return "/api/sessions/" + e.session.Hex() + "/items/" + itemID.Hex() + suffix
}

func (e *testEnv) score(itemID primitive.ObjectID, email string, retrieval, scope, safety float64) ScoreUpdate {
	e.t.Helper()
	var out ScoreUpdate
	body := map[string]interface{}{"rubric_scores": map[string]float64{
		dimRetrieval: retrieval, dimScope: scope, dimSafety: safety,
	}}
	if code := e.do(http.MethodPost, e.itemPath(itemID, "/scores"), email, body, &out); code != http.StatusOK {
		e.t.Fatalf("score as %s: status %d", email, code)
	}
	return out
}

func (e *testEnv) setDiscussed(itemID primitive.ObjectID, email string, discussed bool) (int, models.Item) {
	e.t.Helper()
	var out models.Item
	code := e.do(http.MethodPut, e.itemPath(itemID, "/discussion"), email, map[string]bool{"discussed": discussed}, &out)
	return code, out
}

func (e *testEnv) loadItem(itemID primitive.ObjectID) models.Item {
	e.t.Helper()
	var item models.Item
	if err := e.db.Items.FindOne(context.Background(), bson.M{"_id": itemID}).Decode(&item); err != nil {
		e.t.Fatalf("load item: %v", err)
	}
	return item
}

func (e *testEnv) scoreCount(itemID primitive.ObjectID) int64 {
	e.t.Helper()
	n, err := e.db.Scores.CountDocuments(context.Background(), bson.M{"item_id": itemID})
	if err != nil {
		e.t.Fatal(err)
	}
	return n
}
