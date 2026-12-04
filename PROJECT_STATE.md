# Consensus — Project State

A snapshot of where the project stands: what's built, what isn't yet, and where to pick up next.

---

## What this is

"Consensus" is a real-time, multiplayer tool for a research team to collaboratively score and discuss LLM outputs against a shared evaluation rubric. Reviewers join a session, see the same batch of model outputs, submit scores live, see each other's scores and presence update in real time, and get flagged automatically when they disagree.

This is a portfolio/resume project reflecting real software engineering practice — proper structure, error handling, and tests — not a quick hack. **Every feature below was built, then verified live against a real running backend, MongoDB, and browser before being considered done** — not just written and assumed to work.

## Stack (as actually built)

- **Go** backend (chi router, goroutines for the WebSocket hub)
- **WebSockets** (gorilla/websocket) — the live mechanic for presence, score updates, and comments
- **MongoDB** for storage (rubrics and item shapes vary per session, so a document store fits)
- **React** (Vite) frontend, **react-router-dom** for routing
- **bcrypt**-hashed username/password auth (see the Auth section — this is deliberately *not* Google OAuth yet)
- Fonts via Fontshare: **Cabinet Grotesk** (headings/logo) + **General Sans** (body)
- No charting library — the dashboard's charts are hand-built SVG/CSS (a horizontal bar chart and a circular progress ring), consistent with keeping dependencies minimal
- **Docker Compose** for local MongoDB only — no cloud deployment exists yet (see "Not implemented" below)

## Core features (built and verified)

### Sessions — private, not public-to-the-team
A session is one batch of LLM outputs to review: name, rubric, and a list of items. **Sessions are private by default** — only the creator and whoever they explicitly invite can see or access a session (not just "anyone with the link," and not visible to every allowlisted teammate). Inviting someone requires their email to already be on the team's global allowlist. A non-member hitting a session's URL or API gets a 404, not a 403, so a session's existence isn't leaked to people not on it.

### Auth — username/password + allowlist (not Google OAuth)
Real auth: bcrypt-hashed passwords, HMAC-signed database-backed session cookies, an email allowlist that fails closed (empty allowlist = nobody gets in). No password-reset flow exists (deliberately out of scope for a scheme that's meant to be temporary). Every place that cares "who is this request from" reads it through one function (`auth.UserEmail`), so swapping in real Google OAuth later is isolated to the auth package and the login screen — it won't touch session/item/score/comment logic.

### Rubric scoring + disagreement flagging
Default rubric: Retrieval Quality (1–5), Course-Scope Adherence (1–5), Safety/Appropriateness (pass/fail) — configurable per session. Each reviewer's score is saved (one per reviewer per item; resubmitting overwrites, doesn't duplicate) and broadcast live to everyone connected. When 2+ reviewers' scores differ by at least the session's disagreement threshold (default 2 on a scale dimension, or any split verdict on pass/fail), the item is flagged "Needs discussion" for everyone, with a filter to jump straight to flagged items.

### Live presence + comments
A WebSocket hub (one per active session) tracks who's viewing which item and pushes every score/comment update to all connected clients within milliseconds. Every broadcast is a full snapshot, not a delta, so a client that just reconnected after a dropped connection renders correctly from the next message without replaying anything — REST stays the single source of truth throughout, the WebSocket is a live-push convenience layered on top, never a correctness dependency. Comment threads work the same way: post a comment, it appears instantly for every connected reviewer, oldest first.

### Item upload
Items (question, retrieved context, generated answer — matching a research harness's output format) upload via JSON or CSV batch, appended to whatever's already in the session (re-uploading doesn't clobber existing items).

### Export
Download a full session as JSON (everything, nested — items with their scores and comments) or CSV (one row per item×reviewer score, a column per rubric dimension, opens directly in a spreadsheet — comments are JSON-only since a discussion thread has no natural per-row shape).

### Dashboard
The landing page is a real dashboard computed from live data (no fabricated numbers, no separate data store for it):
- **Stat cards**: session count, total items, items needing discussion, items awaiting your own score
- **"Needs your attention" task list**: flagged items + your unscored items, each linking straight to that exact item (not just the session)
- **Two progress rings**: % of items scored (green — completion is always positive), % in agreement (color scales with the value: green ≥80%, amber 50–80%, red below that)
- **A bar chart**: disagreement count by rubric dimension, red-toned, showing which dimension is causing the most disagreement across sessions
- Sidebar shows live "Needs discussion" / "Awaiting your score" counts too (same underlying computation as the dashboard, so they can't drift apart), collapsing to a numeric badge when the sidebar is collapsed

### Design
- Real logo asset (not a placeholder — the actual provided PNG, trimmed and used directly, with a matching favicon)
- Persistent collapsible sidebar (brand mark, Dashboard nav, live quick-stats, a "Recent sessions" list, user account footer)
- Color used deliberately sparingly: violet/indigo brand color reserved for primary actions, active states, and the logo; agreement/disagreement/status data uses semantic green/amber/red instead, not brand color, so a bad number actually *reads* as bad
- Animations throughout: page-enter transitions, staggered list/card entrances, hover/press micro-interactions, skeleton loading states, animated gradient blobs on the auth screen, avatar pop-in, chart bars/rings animating in from zero rather than appearing instantly

## What is explicitly NOT implemented yet

- **Google OAuth** — auth is real username/password today, chosen to avoid a Google Cloud Console detour early on. Real Google OAuth credentials come later; the swap is isolated to `internal/auth` and the login screen.
- **Azure deployment / Terraform infrastructure** — nothing has been provisioned or deployed. No Terraform files exist yet. This was deliberately deferred from the start of the project. `MONGODB_URI` is the only thing that would need to change to move from local Docker Mongo to MongoDB Atlas, and the backend already builds into a portable Docker image, but no cloud resources exist and no deployment has happened.

## Project structure (actual)

```
consensus/
├── backend/
│   ├── main.go
│   ├── internal/
│   │   ├── config/      # env var loading
│   │   ├── models/      # session (with Members), item, score, comment, user structs
│   │   ├── db/          # MongoDB connection + indexes
│   │   ├── parse/       # JSON/CSV item-batch parsing
│   │   ├── auth/        # bcrypt + allowlist + signed sessions (username/password, not OAuth)
│   │   ├── scoring/     # rubric validation + disagreement detection (pure, unit-tested)
│   │   ├── export/      # JSON/CSV rendering (pure, unit-tested)
│   │   ├── ws/           # WebSocket hub: connections, presence, broadcast
│   │   └── handlers/      # REST endpoints, including membership.go (session access control)
│   └── Dockerfile
├── frontend/
│   └── src/
│       ├── components/   # AuthForm, Dashboard, Sidebar, SessionView, ItemCard,
│       │                 # RubricScorer, CommentThread, PresenceIndicator, Logo, charts
│       ├── lib/stats.js  # shared dashboard/sidebar stats aggregation
│       ├── hooks/useWebSocket.js
│       └── api.js
├── docker-compose.yml    # local MongoDB only
└── README.md
```

## Setup (local only — no cloud deployment exists)

See the project README for full instructions. Short version:
```bash
docker compose up -d               # local MongoDB
cd backend && cp .env.example .env && go run .
cd frontend && npm install && npm run dev
```
