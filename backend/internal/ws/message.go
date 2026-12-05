// Package ws is the WebSocket hub: one lightweight "room" per review
// session, tracking which reviewers are connected, broadcasting presence
// as they move between items, and (starting Phase 5) relaying score and
// comment updates the REST handlers write to Mongo out to every other
// connected client in real time.
//
// Every outbound message is a full snapshot, not a delta (e.g. "here is
// everyone currently viewing something" rather than "reviewer X started
// viewing item Y"). That's deliberate: a client that just reconnected
// after a dropped connection can render correctly from the next message
// it receives without needing to replay history it may have missed.
package ws

import "encoding/json"

// envelope is the wire format for every message the hub sends: a type tag
// plus a type-specific payload.
type envelope struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

// encode wraps payload in an envelope tagged with msgType.
func encode(msgType string, payload interface{}) ([]byte, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return json.Marshal(envelope{Type: msgType, Payload: raw})
}

// Outbound message types.
const (
	// TypePresence carries a full []PresenceEntry snapshot of who is
	// currently connected to the session and which item (if any) each
	// reviewer is looking at.
	TypePresence = "presence"

	// TypeScoreUpdate carries a handlers.ScoreUpdate (the submitted score
	// plus the item's recomputed disagreement flag) — broadcast whenever
	// any reviewer submits or changes a score. In a blind session, a
	// member who hasn't scored that item gets it with "hidden": true and
	// only who scored, not the values or the flag.
	TypeScoreUpdate = "score_update"

	// TypeComment carries a models.Comment — broadcast whenever a new
	// comment is posted. In a blind session it goes only to members who
	// have scored that item.
	TypeComment = "comment"

	// TypeItemUpdate carries a full models.Item snapshot, broadcast when
	// an item's discussion state changes (marked discussed or reopened by
	// a member). Automatic reopens ride on TypeScoreUpdate instead, since
	// they happen as part of a score submission. In a blind session it goes
	// only to members who have scored that item.
	TypeItemUpdate = "item_update"

	// TypeSessionUpdate carries a full models.Session snapshot, broadcast
	// when the session changes as a whole: blind scoring turned on or off,
	// a member invited, or items added. What each member may see can
	// change with it, so clients reload the session's data on receipt.
	TypeSessionUpdate = "session_update"

	// TypeError carries {"message": string} for a problem with an
	// inbound message (e.g. malformed JSON) that doesn't warrant closing
	// the connection.
	TypeError = "error"
)

// PresenceEntry describes one connected reviewer's current focus.
type PresenceEntry struct {
	ReviewerEmail string `json:"reviewer_email"`
	// ItemID is the item this reviewer is currently viewing, or "" if
	// they're on the session's item list rather than a specific item.
	ItemID string `json:"item_id,omitempty"`
}

// inboundMessage is the shape a client is expected to send. Only
// "view_item" exists today; unrecognized types are ignored rather than
// closing the connection, so a slightly newer/older client doesn't get
// disconnected over a protocol mismatch.
type inboundMessage struct {
	Type   string `json:"type"`
	ItemID string `json:"item_id"`
}

// TypeViewItem: a reviewer navigated to (or away from, with ItemID="")
// a specific item.
const TypeViewItem = "view_item"
