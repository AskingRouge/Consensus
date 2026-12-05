package ws

import (
	"log"
	"sync"

	"github.com/gorilla/websocket"
)

// sessionHub is the set of clients currently connected to one review
// session. It's created on the first connection and torn down once the
// last client leaves — an idle session costs nothing.
type sessionHub struct {
	id string

	mu      sync.Mutex
	clients map[*Client]struct{}
	// closed is set (under mu) the moment the last client leaves. A closed
	// sessionHub is on its way out of Hub.sessions and never accepts
	// another client — a newcomer gets a fresh sessionHub instead (see
	// Hub.join), so nobody can end up in a hub that's no longer reachable
	// by Hub.Broadcast.
	closed bool

	// onEmpty is called (at most once) when the last client disconnects,
	// so the owning Hub can drop this sessionHub from its map.
	onEmpty func()
}

func newSessionHub(id string, onEmpty func()) *sessionHub {
	return &sessionHub{
		id:      id,
		clients: make(map[*Client]struct{}),
		onEmpty: onEmpty,
	}
}

// addClient registers c, reporting false (and registering nothing) if
// this hub has already been closed because its last client left.
func (sh *sessionHub) addClient(c *Client) bool {
	sh.mu.Lock()
	defer sh.mu.Unlock()
	if sh.closed {
		return false
	}
	sh.clients[c] = struct{}{}
	return true
}

// disconnect removes c from the hub, closes its send channel, and
// notifies remaining clients of the presence change — or, if c was the
// last client, closes the hub and tears it down via onEmpty. Safe to call
// more than once for the same client.
func (sh *sessionHub) disconnect(c *Client) {
	sh.mu.Lock()
	_, existed := sh.clients[c]
	delete(sh.clients, c)
	empty := existed && len(sh.clients) == 0
	if empty {
		sh.closed = true
	}
	sh.mu.Unlock()

	if !existed {
		return
	}
	c.close()

	if empty {
		sh.onEmpty()
		return
	}
	sh.broadcastPresence()
}

func (sh *sessionHub) snapshotClients() []*Client {
	sh.mu.Lock()
	defer sh.mu.Unlock()
	out := make([]*Client, 0, len(sh.clients))
	for c := range sh.clients {
		out = append(out, c)
	}
	return out
}

// broadcast sends msgType/payload to every currently-connected client.
func (sh *sessionHub) broadcast(msgType string, payload interface{}) {
	data, err := encode(msgType, payload)
	if err != nil {
		log.Printf("ws: failed to encode %s message: %v", msgType, err)
		return
	}
	for _, c := range sh.snapshotClients() {
		c.trySend(data)
	}
}

// broadcastEach sends msgType to every connected client with the payload
// payloadFor returns for that client's email, skipping clients it returns
// nil for. Each distinct email is encoded once.
func (sh *sessionHub) broadcastEach(msgType string, payloadFor func(email string) interface{}) {
	encoded := map[string][]byte{}
	for _, c := range sh.snapshotClients() {
		data, seen := encoded[c.email]
		if !seen {
			if payload := payloadFor(c.email); payload != nil {
				var err error
				data, err = encode(msgType, payload)
				if err != nil {
					log.Printf("ws: failed to encode %s message: %v", msgType, err)
					return
				}
			}
			encoded[c.email] = data
		}
		if data != nil {
			c.trySend(data)
		}
	}
}

// broadcastPresence sends a full presence snapshot to everyone in the
// session — see the package doc for why this is a snapshot, not a delta.
func (sh *sessionHub) broadcastPresence() {
	clients := sh.snapshotClients()
	entries := make([]PresenceEntry, 0, len(clients))
	for _, c := range clients {
		entries = append(entries, PresenceEntry{
			ReviewerEmail: c.email,
			ItemID:        c.viewingItem(),
		})
	}
	sh.broadcast(TypePresence, entries)
}

// Hub owns one sessionHub per review session with connected clients.
// There's exactly one Hub per server process, constructed in main.go and
// shared between the WebSocket upgrade handler and (from Phase 5 on) the
// REST handlers that need to broadcast score/comment updates.
type Hub struct {
	mu       sync.Mutex
	sessions map[string]*sessionHub
}

// NewHub constructs an empty Hub.
func NewHub() *Hub {
	return &Hub{sessions: make(map[string]*sessionHub)}
}

// join creates a Client for conn/email and registers it with sessionID's
// sessionHub, creating that hub if needed, and returns both.
//
// Choosing the hub and adding the client happen under h.mu as one step.
// Otherwise a newcomer could pick up the existing hub just as its last
// client leaves, get added to it, and then have onEmpty drop that hub
// from h.sessions — leaving the newcomer connected but unreachable by
// Broadcast, silently missing every score and comment update.
func (h *Hub) join(sessionID string, conn *websocket.Conn, email string) (*sessionHub, *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.joinLocked(sessionID, conn, email)
}

// joinLocked is join's body; the caller must hold h.mu.
func (h *Hub) joinLocked(sessionID string, conn *websocket.Conn, email string) (*sessionHub, *Client) {
	if sh, ok := h.sessions[sessionID]; ok {
		c := newClient(sh, conn, email)
		if sh.addClient(c) {
			return sh, c
		}
		// That hub's last client has just left and it's closed; its
		// onEmpty is waiting on h.mu to remove it. Replace it below —
		// onEmpty only deletes the map entry if it still points at the
		// old hub, so it won't touch the replacement.
	}

	sh := h.newSessionHubLocked(sessionID)
	c := newClient(sh, conn, email)
	sh.addClient(c) // a brand-new hub can't be closed yet
	return sh, c
}

// newSessionHubLocked creates a sessionHub for sessionID and stores it in
// h.sessions, replacing any closed one. The caller must hold h.mu.
func (h *Hub) newSessionHubLocked(sessionID string) *sessionHub {
	var sh *sessionHub
	sh = newSessionHub(sessionID, func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		// Only remove if this is still the hub instance we created — a
		// fresh connection may have already replaced it after this one
		// went idle, and we must not delete that newer hub.
		if h.sessions[sessionID] == sh {
			delete(h.sessions, sessionID)
		}
	})
	h.sessions[sessionID] = sh
	return sh
}

// Broadcast pushes msgType/payload to every client currently connected to
// sessionID. REST handlers call this after a successful write to Mongo
// (score submission, comments) so every other open tab sees the change
// live. If nobody is connected to that session right now, this is a
// no-op — Mongo remains the source of truth regardless; the WebSocket
// push is purely a live-update convenience on top of it.
func (h *Hub) Broadcast(sessionID string, msgType string, payload interface{}) {
	h.mu.Lock()
	sh, ok := h.sessions[sessionID]
	h.mu.Unlock()
	if !ok {
		return
	}
	sh.broadcast(msgType, payload)
}

// BroadcastEach is Broadcast with a payload chosen per recipient: for each
// connected client, payloadFor(email) is sent, or nothing if it returns
// nil. Blind sessions use it so a reviewer is only sent the results of
// items they have scored.
func (h *Hub) BroadcastEach(sessionID string, msgType string, payloadFor func(email string) interface{}) {
	h.mu.Lock()
	sh, ok := h.sessions[sessionID]
	h.mu.Unlock()
	if !ok {
		return
	}
	sh.broadcastEach(msgType, payloadFor)
}
