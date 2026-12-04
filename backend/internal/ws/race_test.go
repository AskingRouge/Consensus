package ws

import (
	"sync"
	"testing"
	"time"
)

func TestClient_TrySendAfterCloseIsNoop(t *testing.T) {
	sh := newSessionHub("s1", func() {})
	c := newClient(sh, nil, "alice@unc.edu")
	sh.addClient(c)
	sh.disconnect(c)

	c.trySend([]byte("late message")) // must not panic on the closed channel
}

// TestHub_JoinWhileLastClientLeavingGetsReachableHub replays, in a fixed
// order, the interleaving that used to orphan a client: the last client
// leaves (its hub goes empty), and a new client joins before onEmpty has
// removed that hub from Hub.sessions. The newcomer must end up in a hub
// Broadcast can reach, not in the one being torn down.
func TestHub_JoinWhileLastClientLeavingGetsReachableHub(t *testing.T) {
	h := NewHub()
	old, alice := h.join("s1", nil, "alice@unc.edu")

	// Hold h.mu so alice's disconnect closes the hub and then blocks
	// inside onEmpty, waiting for the lock.
	h.mu.Lock()
	disconnected := make(chan struct{})
	go func() {
		old.disconnect(alice)
		close(disconnected)
	}()
	waitUntil(t, func() bool {
		old.mu.Lock()
		defer old.mu.Unlock()
		return old.closed
	})

	// bob's join gets h.mu before the pending onEmpty does.
	sh, bob := h.joinLocked("s1", nil, "bob@unc.edu")
	h.mu.Unlock()
	<-disconnected // onEmpty has now run

	if sh == old {
		t.Fatal("bob was added to the hub that was being torn down")
	}

	h.Broadcast("s1", TypeScoreUpdate, map[string]string{"item_id": "i1"})
	select {
	case <-bob.send:
	case <-time.After(time.Second):
		t.Fatal("bob is connected but unreachable by Hub.Broadcast")
	}
}

func waitUntil(t *testing.T, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatal("timed out waiting for condition")
		}
		time.Sleep(time.Millisecond)
	}
}

// TestSessionHub_ConcurrentBroadcastAndDisconnectDoesNotPanic hammers one
// session with several concurrent broadcasters while clients are being
// disconnected — both explicitly and by overflowing their send buffers
// (nothing drains them here). A broadcaster that snapshotted a client
// just before another goroutine disconnected it must not send on that
// client's now-closed channel: that panics, and a panic in a readPump
// goroutine has no recover, so it would take the whole server down.
func TestSessionHub_ConcurrentBroadcastAndDisconnectDoesNotPanic(t *testing.T) {
	const (
		rounds       = 200
		clients      = 20
		broadcasters = 4
		messages     = 50
	)

	for round := 0; round < rounds; round++ {
		sh := newSessionHub("s1", func() {})
		cs := make([]*Client, clients)
		for i := range cs {
			cs[i] = newClient(sh, nil, "reviewer@unc.edu")
			sh.addClient(cs[i])
		}

		var wg sync.WaitGroup
		for b := 0; b < broadcasters; b++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for m := 0; m < messages; m++ {
					sh.broadcast(TypeScoreUpdate, map[string]int{"m": m})
				}
			}()
		}
		for _, c := range cs {
			wg.Add(1)
			go func(c *Client) {
				defer wg.Done()
				sh.disconnect(c)
			}(c)
		}
		wg.Wait()
	}
}
