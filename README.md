# Consensus

A real-time, multiplayer tool for a research team to collaboratively score and discuss LLM outputs against a shared evaluation rubric. Reviewers join the same session, see the same batch of model outputs, submit scores live, and see each other's scores and presence update in real time. Items where reviewers disagree get flagged for discussion.

## Status

Built in phases; this checklist tracks progress.

- [x] **Phase 1** — Go backend skeleton, MongoDB models, REST CRUD for sessions/items (no auth, no WebSockets yet)
- [x] **Phase 2** — Auth + allowlist middleware *(username/password for now — see note below)*
- [x] **Phase 3** — WebSocket hub: connection management, broadcasting presence and (from Phase 5) score updates
- [x] **Phase 4** — React frontend: login/signup, session list, session view, item cards, live presence
- [x] **Phase 5** — Rubric scoring UI + disagreement flagging logic (backend + frontend)
- [x] **Phase 6** — Comment threads, live via WebSocket
- [x] **Phase 7** — Export functionality (JSON/CSV)
- [ ] Phase 8 — Terraform infrastructure + Azure deployment *(deliberately deferred — see note below)*
- [x] **Phase 9** — Final README + architecture write-up

> **Azure/Terraform note:** deployment is on hold for now while the core app is finished locally. Everything is built so the eventual move is a config change, not a rewrite — `MONGODB_URI` is the only thing that changes to go from the local `docker-compose` Mongo to MongoDB Atlas, and the backend already builds into a portable Docker image. The `infra/` Terraform and Azure-specific docs will be added in Phase 8.

> **Auth note:** Phase 2 is built as **username/password** rather than Google OAuth for now, to unblock development without a Google Cloud Console detour. It's a real implementation (bcrypt-hashed passwords, database-backed sessions, an email allowlist that fails closed) — not a stub — but it's deliberately temporary: no password-reset flow exists, since that's meaningful additional surface area (email infra or a manual admin process) not worth building for a scheme that's getting replaced. Every place that cares "who is this request from" reads it through `auth.UserEmail(r)`, so swapping in real Google OAuth later touches `internal/auth` and the login screen only — not the session/item/score/comment handlers.

## Stack

| Piece | Choice | Why |
|---|---|---|
| Backend | Go | Goroutines make many concurrent WebSocket connections (one per active reviewer) cheap and simple to reason about. |
| Realtime | WebSockets | Live score updates, presence, and disagreement flags need push, not polling — this is the core mechanic, not a bolt-on. |
| Database | MongoDB | Rubrics and item shapes vary by research batch; a document store fits that better than a fixed relational schema. |
| Frontend | React | A multi-user dashboard with frequently-updating state (scores, presence, flags) fits component-based UI with real state management. |
| Deployment | Azure Container Apps + MongoDB Atlas | *(deferred, see above)* |
| IaC | Terraform | *(deferred, see above)* |

## Architecture

The backend is one Go binary. REST handlers do the reads and writes to MongoDB; a lightweight WebSocket hub — one room per active session, tracked in memory — pushes updates to everyone connected to that session. The flow is always the same: a handler writes to Mongo, then calls `Hub.Broadcast`, and every open tab on that session gets the same message within milliseconds. Each message carries whole records — the complete presence list, or a score alongside the item's freshly recomputed disagreement flag — rather than patches to apply. Messages sent while a client's connection was down are not replayed, so when the socket comes back the client reloads the session over REST and is current again. REST stays the single source of truth throughout: the WebSocket is a live-push convenience layered on top of it, never a correctness dependency, so a reviewer whose socket briefly drops still gets a fully correct result from the HTTP response alone.

Go earns its place here specifically because of that hub: handling many concurrent, long-lived WebSocket connections is exactly what goroutines are for — each connection gets its own reader/writer goroutine pair, and the standard library's concurrency primitives (channels, mutexes) make the hub's register/broadcast/disconnect logic something you can actually reason about and verify with `go test -race`, rather than a source of subtle bugs. MongoDB earns its place because a research team's rubric and item shape genuinely vary between evaluation batches — one session might score three dimensions on a 1-5 scale, the next might add a pass/fail dimension or change the scale — and a document store lets that live as configuration inside the session document itself, rather than forcing a schema migration every time the rubric changes.

## Project layout

```
consensus/
├── backend/            # Go API server
│   ├── main.go
│   ├── internal/
│   │   ├── config/     # env var loading
│   │   ├── models/     # session, item, score, comment structs
│   │   ├── db/          # MongoDB connection + indexes
│   │   ├── parse/        # JSON/CSV item-batch parsing
│   │   ├── handlers/      # REST endpoints
│   │   ├── auth/            # username/password auth + allowlist (Phase 2; OAuth later)
│   │   ├── scoring/           # rubric validation + disagreement detection (pure, heavily tested)
│   │   ├── discussion/        # Discussed state: mark, reopen, auto-reopen rules (pure, tested)
│   │   ├── blind/             # what a member may see of a blind session (pure, tested)
│   │   ├── ws/                  # WebSocket hub: connections, presence, broadcast
│   │   └── export/                # JSON/CSV rendering (pure, tested)
│   └── Dockerfile
├── frontend/           # React app (Vite)
│   └── src/
│       ├── components/  # AuthForm, Dashboard, SessionOptions, Sidebar, PageBar, SessionView, CommentThread, PresenceIndicator
│       │   └── session/   # the session view's parts: item list, reading column, the room (staves + score dock), overview
│       ├── lib/           # room.js and dashboard.js (view logic, tested), stats.js, sessionOptions.js
│       ├── hooks/         # useWebSocket — reconnect-with-backoff, presence/score/comment state
│       ├── api.js          # REST client (fetch + cookies)
│       └── App.jsx          # routing + auth gate
├── infra/              # Terraform (Phase 8, deferred)
└── docker-compose.yml  # local MongoDB for dev
```

## Prerequisites

- **Go 1.22+** — [go.dev/dl](https://go.dev/dl/)
- **Docker** (for local MongoDB) — or a MongoDB Atlas connection string, see below
- **Node 20.19+ or 22.12+** — the frontend's toolchain (Vite 8) requires it; older Node 20.x releases fail to install

## Local setup

### 1. Start MongoDB

Easiest option — a local container via docker-compose (from the repo root):

```bash
docker compose up -d
```

This matches what MongoDB Atlas provides, so moving to Atlas later is just swapping `MONGODB_URI` — no code changes. If you'd rather set up Atlas's free tier now instead of running Mongo locally:

1. Go to [mongodb.com/cloud/atlas/register](https://www.mongodb.com/cloud/atlas/register) and create a free account.
2. Create a free (M0) cluster.
3. Under **Database Access**, add a database user with a username/password.
4. Under **Network Access**, add your current IP (or `0.0.0.0/0` for local dev only).
5. Click **Connect > Drivers**, copy the `mongodb+srv://...` connection string, and use it as `MONGODB_URI` below.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

The defaults in `.env.example` already point at the local docker-compose Mongo, so no edits are needed for local dev. If you're using Atlas, replace `MONGODB_URI` with your `mongodb+srv://...` string.

Set `ALLOWED_EMAILS` to a comma-separated list of the emails allowed to sign up (e.g. `you@unc.edu,teammate@unc.edu`) — signup is rejected for anyone else. `SESSION_SECRET` can be left blank for local dev (the server generates a random one and logs a warning); set a real one — `openssl rand -base64 32` — before deploying anywhere, or every login breaks on restart.

### 3. Run it

```bash
cd backend
go mod tidy   # first time only, resolves dependencies
go run .
```

You should see:

```
consensus backend listening on :8080 (frontend origin: http://localhost:5173)
```

### 4. Try the API

The frontend (step 6 below) is the normal way to use this, but the REST API works standalone too — useful for scripting or debugging. Pass `-c cookies.txt` on the request that logs you in and `-b cookies.txt` on every request after, so your session cookie carries over between calls.

```bash
# health check (no auth needed)
curl http://localhost:8080/healthz

# sign up (email must be in ALLOWED_EMAILS; password 8+ chars) — logs you
# in immediately, saving the session cookie to cookies.txt
curl -c cookies.txt -X POST http://localhost:8080/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email": "you@unc.edu", "password": "a-real-password"}'

# on later visits, log in instead of signing up again
curl -c cookies.txt -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "you@unc.edu", "password": "a-real-password"}'

# who am I?
curl -b cookies.txt http://localhost:8080/api/auth/me

# create a session
curl -b cookies.txt -X POST http://localhost:8080/api/sessions \
  -H "Content-Type: application/json" \
  -d '{"name": "Week 3 Course-Scope Eval"}'

# list sessions
curl -b cookies.txt http://localhost:8080/api/sessions

# upload a batch of items (JSON or CSV — matches the research harness's
# question / retrieved_context / generated_answer output shape)
curl -b cookies.txt -X POST "http://localhost:8080/api/sessions/<SESSION_ID>/items/upload" \
  -F "file=@items.json"

# list items in a session
curl -b cookies.txt http://localhost:8080/api/sessions/<SESSION_ID>/items

# log out
curl -b cookies.txt -c cookies.txt -X POST http://localhost:8080/api/auth/logout
```

Example `items.json`:

```json
[
  {
    "question": "What is the withdrawal deadline?",
    "retrieved_context": "syllabus.pdf p2",
    "generated_answer": "The withdrawal deadline is March 3rd."
  }
]
```

A CSV with the header `question,retrieved_context,generated_answer` works the same way — pass `?format=csv` if the filename doesn't end in `.csv`.

### 5. Try the WebSocket (live presence)

Each review session has a WebSocket at `ws://localhost:8080/ws/sessions/<SESSION_ID>` — it authenticates with the exact same session cookie as the REST API, so there's no separate WebSocket login step. Every connected client immediately gets, and receives again on any change, a full presence snapshot:

```json
{"type": "presence", "payload": [
  {"reviewer_email": "you@unc.edu", "item_id": "6a9f..."},
  {"reviewer_email": "teammate@unc.edu"}
]}
```

A client tells the server which item it's looking at by sending:

```json
{"type": "view_item", "item_id": "6a9f..."}
```

(`item_id: ""` means "not viewing a specific item" — e.g. back on the session's item list.) The frontend (step 6) drives this automatically, but you can also try it directly with any WebSocket client — e.g. [websocat](https://github.com/vi/websocat): `websocat "ws://localhost:8080/ws/sessions/<SESSION_ID>" -H "Cookie: consensus_session=<value from cookies.txt>"`.

Score updates broadcast on this same connection as `score_update` messages (`{"score": {...}, "flagged": bool, "disagreeing_dimensions": [...], "discussion": {...}}`, with `discussion` omitted for an item never marked discussed); new comments broadcast as `comment` messages carrying the comment itself; marking an item discussed or reopening it broadcasts an `item_update` message carrying the full item; turning blind scoring on or off, inviting a member, or adding items broadcasts a `session_update` message carrying the session, and clients reload the session's data when it arrives. In a blind session, a member who hasn't scored the item gets `score_update` as `{"score": {...without rubric_scores...}, "hidden": true}` and doesn't get that item's `comment` or `item_update` messages at all.

### 6. Run the frontend

With the backend still running (steps 1-3 above):

```bash
cd frontend
npm install   # first time only
npm run dev
```

Open **http://localhost:5173**. Sign up with an allowlisted email, create a session, upload a JSON/CSV batch (a file picker button, no curl needed now), and click into an item — you'll see the "Live" connection badge and everyone's presence avatars update in real time as reviewers move between items.

**Sessions are private by default** — being on the team's `ALLOWED_EMAILS` allowlist gets you into the app, but a session itself is only visible to its creator and whoever they've explicitly invited (the avatar row + "+ Invite" box at the top of a session). An allowlisted teammate who isn't invited can't see the session in their list and gets a 404 if they try the URL directly — sharing a session's link only works as an invite *after* you've added that person, it isn't the access control by itself.

Click a rubric score and submit — it's saved immediately and pushed live to every other connected reviewer. Once two reviewers have scored the same item and their ratings differ by at least the session's disagreement threshold (2, by default, on a scale dimension; any split verdict on a pass/fail dimension), the item is flagged "Needs discussion" for everyone, with a filter in the item list to jump straight to flagged items.

If you want to see two reviewers disagree, open the same session URL in two browsers (or a normal + private window) signed in as two different allowlisted accounts, and score the same item differently.

Once the team has talked a flagged item through, any member can mark it **discussed** (`PUT /api/sessions/{id}/items/{itemID}/discussion` with `{"discussed": true}`; `false` reopens it). The mark records who and when, and it never touches the scores, the flag, or the disagreeing dimensions, so the real spread stays visible and exported. If a later score makes a dimension disagree that wasn't disagreeing just before it, the item reopens automatically, recording the reviewer whose score caused it. An item with no current disagreement can't be marked (409). In the session view it sits at the top of the room panel, with Mark discussed and Reopen.

Under **Rubric, threshold and blind scoring** below the new-session box you can set the session's rubric (any number of 1–N scale and pass/fail dimensions), its disagreement threshold, and **blind scoring**, which is on for a new session unless you untick it. In a blind session each item stays sealed for you until you've scored it: the server leaves out the other reviewers' scores, the disagreement flag, the Discussed state and the comments on that item, both from the REST responses and from the live updates. You still see who has scored and when, but not what they gave. You can't comment on an item or change its Discussed state before scoring it, and export works once you've scored every item, since the export holds everyone's results. Only the session's creator can turn blind scoring on or off (`PUT /api/sessions/{id}/blind` with `{"blind": true}`), and only until the first score is in; after that the setting is locked.

Every item also has a discussion thread — post a comment and it appears instantly for every other connected reviewer, oldest first, with your own comments visually distinguished from others'.

**Export JSON** / **Export CSV** in the session header download the full session — every item, every reviewer's scores, and (JSON only) every comment — for the research team's own pipeline. JSON nests everything per item; CSV is one row per (item, reviewer) score with a column per rubric dimension, so it opens directly in a spreadsheet. An item nobody has scored yet still gets a row/entry in both, so the export always reflects the whole session, not just the scored parts. Comments aren't in the CSV — a discussion thread doesn't have a natural one-row-per-item shape — so use JSON if you need those. Both formats include each item's discussed state: JSON nests it under the item, and CSV adds `discussion_status`, `discussed_by`, `discussed_at`, `reopened_by`, `reopened_at`, and `reopen_reason` as the last columns (blank for an item never marked discussed).

### 7. Run the tests

```bash
cd backend
go test ./...

# Also run the HTTP integration tests, which need the MongoDB from step 1.
# Each test uses its own throwaway database and drops it afterwards.
CONSENSUS_TEST_MONGODB_URI=mongodb://localhost:27017 go test ./...

cd frontend
npm run build   # also runs Vite's own type/bundle checks
npm run lint
npm test        # unit tests for the session view and dashboard logic (node --test)
```

## Endpoints

| Method | Path | Auth required | Description |
|---|---|---|---|
| GET | `/healthz` | no | Liveness check |
| POST | `/api/auth/signup` | no | Create an account (email must be allowlisted); logs in |
| POST | `/api/auth/login` | no | Log in with email/password |
| POST | `/api/auth/logout` | no | Clear the current session |
| GET | `/api/auth/me` | yes | Current logged-in user's email |
| POST | `/api/sessions` | yes | Create a session (`rubric`, `disagreement_threshold` and `blind` optional; blind unless `"blind": false`, default rubric and threshold otherwise); you're its first member |
| GET | `/api/sessions` | yes | List sessions you're a member of |
| GET | `/api/sessions/{id}` | member | Get one session |
| POST | `/api/sessions/{id}/invite` | member | Invite an allowlisted teammate into this session |
| PUT | `/api/sessions/{id}/blind` | creator | Turn blind scoring on or off (`{"blind": true}`); only before the first score |
| GET | `/api/sessions/{id}/items` | member | List items in a session |
| POST | `/api/sessions/{id}/items/upload` | member | Upload a JSON or CSV batch of items |
| POST | `/api/sessions/{id}/items/{itemID}/scores` | member | Submit/update your score for one item |
| GET | `/api/sessions/{id}/scores` | member | List every score in the session |
| POST | `/api/sessions/{id}/items/{itemID}/comments` | member | Post a comment on one item |
| GET | `/api/sessions/{id}/comments` | member | List every comment in the session |
| PUT | `/api/sessions/{id}/items/{itemID}/discussion` | member | Mark a flagged item discussed (`{"discussed": true}`) or reopen it (`false`) |
| GET | `/api/sessions/{id}/export?format=json\|csv` | member | Download the full session (items, scores, comments — JSON only); in a blind session, once you've scored every item |
| GET (WS) | `/ws/sessions/{id}` | member | Live presence, score, comment, discussed-state and session-setting updates |

In a blind session, the item, score and comment lists, and the live updates, only include another reviewer's results on an item once you've scored it. "creator" means the member who created the session.

"member" means logged in *and* on that specific session's Members list — a non-member gets a 404, same as a session that doesn't exist, so its existence isn't leaked to people who aren't on it.

Every core feature in the original build order is done — sessions, auth, live scoring, disagreement flagging, comments, and export, all verified against a real running stack. What's left is the two things deliberately deferred: real Google OAuth (see the auth note above) and Terraform/Azure deployment (see the note above) — both isolated by design so picking them up later is additive, not a rewrite.
