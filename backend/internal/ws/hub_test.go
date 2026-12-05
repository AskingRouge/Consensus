package ws

import (
	"encoding/json"
	"testing"
	"time"
)

// recvPresence reads one message from a client's outbound channel and
// decodes it as a presence snapshot, failing the test if nothing arrives
// in time or it isn't a presence message.
func recvPresence(t *testing.T, c *Client) []PresenceEntry {
	t.Helper()
	select {
	case data := <-c.send:
		var env envelope
		if err := json.Unmarshal(data, &env); err != nil {
			t.Fatalf("bad envelope: %v", err)
		}
		if env.Type != TypePresence {
			t.Fatalf("type = %q, want %q", env.Type, TypePresence)
		}
		var entries []PresenceEntry
		if err := json.Unmarshal(env.Payload, &entries); err != nil {
			t.Fatalf("bad payload: %v", err)
		}
		return entries
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for presence message")
		return nil
	}
}

func TestSessionHub_AddClientBroadcastsPresence(t *testing.T) {
	sh := newSessionHub("s1", func() {})
	c := newClient(sh, nil, "alice@unc.edu")

	sh.addClient(c)
	sh.broadcastPresence()

	entries := recvPresence(t, c)
	if len(entries) != 1 || entries[0].ReviewerEmail != "alice@unc.edu" {
		t.Errorf("unexpected presence: %+v", entries)
	}
}

func TestSessionHub_ViewItemReflectedInPresence(t *testing.T) {
	sh := newSessionHub("s1", func() {})
	c := newClient(sh, nil, "alice@unc.edu")
	sh.addClient(c)
	sh.broadcastPresence()
	recvPresence(t, c) // drain the initial snapshot

	c.setViewingItem("item-42")
	sh.broadcastPresence()

	entries := recvPresence(t, c)
	if len(entries) != 1 || entries[0].ItemID != "item-42" {
		t.Errorf("unexpected presence: %+v", entries)
	}
}

func TestSessionHub_DisconnectLastClientCallsOnEmpty(t *testing.T) {
	emptied := make(chan struct{}, 1)
	sh := newSessionHub("s1", func() { emptied <- struct{}{} })
	c := newClient(sh, nil, "alice@unc.edu")
	sh.addClient(c)

	sh.disconnect(c)

	select {
	case <-emptied:
	case <-time.After(time.Second):
		t.Fatal("onEmpty was not called after the last client disconnected")
	}

	if _, stillOpen := <-c.send; stillOpen {
		t.Error("client's send channel should be closed after disconnect")
	}
}

func TestSessionHub_DisconnectOneOfTwoBroadcastsUpdatedPresence(t *testing.T) {
	sh := newSessionHub("s1", func() { t.Fatal("onEmpty should not fire while a client remains") })
	a := newClient(sh, nil, "alice@unc.edu")
	b := newClient(sh, nil, "bob@unc.edu")
	sh.addClient(a)
	sh.addClient(b)

	sh.disconnect(a)

	entries := recvPresence(t, b)
	if len(entries) != 1 || entries[0].ReviewerEmail != "bob@unc.edu" {
		t.Errorf("expected only bob left in presence, got %+v", entries)
	}
}

func TestSessionHub_DisconnectIsIdempotent(t *testing.T) {
	calls := 0
	sh := newSessionHub("s1", func() { calls++ })
	c := newClient(sh, nil, "alice@unc.edu")
	sh.addClient(c)

	sh.disconnect(c)
	sh.disconnect(c) // must not panic (double-close) or call onEmpty twice

	if calls != 1 {
		t.Errorf("onEmpty called %d times, want 1", calls)
	}
}

func TestClient_TrySendDisconnectsWhenBufferFull(t *testing.T) {
	sh := newSessionHub("s1", func() {})
	c := newClient(sh, nil, "alice@unc.edu")
	sh.addClient(c)

	// Fill the buffer past capacity so the next send has to drop the
	// client instead of blocking the caller.
	for i := 0; i < sendBufferSize+1; i++ {
		c.trySend([]byte("x"))
	}

	select {
	case _, open := <-c.send:
		if open {
			// Draining is fine; what matters is the hub no longer
			// considers this client connected.
		}
	default:
	}

	if len(sh.snapshotClients()) != 0 {
		t.Error("a client whose buffer overflowed should have been disconnected")
	}
}

func TestHub_BroadcastToUnknownSessionIsNoop(t *testing.T) {
	h := NewHub()
	// Must not panic even though no client has ever connected.
	h.Broadcast("nonexistent", TypeScoreUpdate, map[string]string{"ok": "true"})
}

func TestHub_BroadcastReachesConnectedClient(t *testing.T) {
	h := NewHub()
	_, c := h.join("s1", nil, "alice@unc.edu")

	h.Broadcast("s1", TypeScoreUpdate, map[string]string{"item_id": "i1"})

	select {
	case data := <-c.send:
		var env envelope
		if err := json.Unmarshal(data, &env); err != nil {
			t.Fatalf("bad envelope: %v", err)
		}
		if env.Type != TypeScoreUpdate {
			t.Errorf("type = %q, want %q", env.Type, TypeScoreUpdate)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for broadcast")
	}
}

func TestHub_JoinReusesLiveHub(t *testing.T) {
	h := NewHub()
	a, _ := h.join("s1", nil, "alice@unc.edu")
	b, _ := h.join("s1", nil, "bob@unc.edu")
	if a != b {
		t.Error("join should put clients of the same session in the same hub while it has clients")
	}
}

func TestSessionHub_BroadcastEachPerRecipient(t *testing.T) {
	sh := newSessionHub("s1", func() {})
	alice := newClient(sh, nil, "alice@unc.edu")
	aliceTab2 := newClient(sh, nil, "alice@unc.edu")
	bob := newClient(sh, nil, "bob@unc.edu")
	carol := newClient(sh, nil, "carol@unc.edu")
	for _, c := range []*Client{alice, aliceTab2, bob, carol} {
		sh.addClient(c)
	}

	calls := map[string]int{}
	sh.broadcastEach(TypeComment, func(email string) interface{} {
		calls[email]++
		switch email {
		case "alice@unc.edu":
			return map[string]string{"for": "alice"}
		case "bob@unc.edu":
			return map[string]string{"for": "bob"}
		}
		return nil // carol gets nothing
	})

	if calls["alice@unc.edu"] != 1 {
		t.Errorf("payloadFor called %d times for alice's two tabs, want 1", calls["alice@unc.edu"])
	}

	recvFor := func(c *Client) string {
		t.Helper()
		select {
		case data := <-c.send:
			var env envelope
			if err := json.Unmarshal(data, &env); err != nil {
				t.Fatal(err)
			}
			var p map[string]string
			if err := json.Unmarshal(env.Payload, &p); err != nil {
				t.Fatal(err)
			}
			return p["for"]
		case <-time.After(time.Second):
			t.Fatal("timed out")
			return ""
		}
	}
	if got := recvFor(alice); got != "alice" {
		t.Errorf("alice got %q", got)
	}
	if got := recvFor(aliceTab2); got != "alice" {
		t.Errorf("alice's second tab got %q", got)
	}
	if got := recvFor(bob); got != "bob" {
		t.Errorf("bob got %q", got)
	}
	select {
	case data := <-carol.send:
		t.Errorf("carol should get nothing, got %s", data)
	default:
	}
}
