package handlers

import (
	"bytes"
	"mime/multipart"
	"net/http"
	"testing"

	"consensus/internal/auth"
)

// Members with the session open hear about a new member, so their
// Members list is right without a reload.
func TestLive_InviteTellsTheRoom(t *testing.T) {
	e := newTestEnv(t)
	conn := e.dial(bob)

	if code := e.do(http.MethodPost, e.path("/invite"), alice, map[string]string{"email": dana}, nil); code != http.StatusOK {
		t.Fatalf("invite: status %d", code)
	}

	p := mustNext(t, conn, "session_update")
	members, _ := p["members"].([]interface{})
	found := false
	for _, m := range members {
		if m == dana {
			found = true
		}
	}
	if !found {
		t.Fatalf("session_update members = %v, want %s among them", members, dana)
	}
}

// Members with the session open hear that items were added, so the new
// items show up for them without a reload.
func TestLive_UploadTellsTheRoom(t *testing.T) {
	e := newTestEnv(t)
	conn := e.dial(bob)

	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", "batch.json")
	if err != nil {
		t.Fatal(err)
	}
	part.Write([]byte(`[{"question":"Q?","retrieved_context":"ctx","generated_answer":"A."}]`))
	form.Close()

	req, err := http.NewRequest(http.MethodPost, e.srv.URL+e.path("/items/upload"), &body)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.AddCookie(&http.Cookie{Name: auth.CookieName, Value: e.cookies[alice]})
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("upload: status %d", resp.StatusCode)
	}

	mustNext(t, conn, "session_update")
}
