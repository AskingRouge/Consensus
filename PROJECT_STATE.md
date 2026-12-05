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
- Fonts bundled with the app (Fontsource npm packages, no external font host): **Public Sans** for the interface, **Source Serif 4** for the material being reviewed
- No charting library: the staves, mini axes and item strips are hand-built SVG/CSS, keeping dependencies minimal
- **Docker Compose** for local MongoDB only — no cloud deployment exists yet (see "Not implemented" below)

## Core features (built and verified)

### Sessions — private, not public-to-the-team
A session is one batch of LLM outputs to review: name, rubric, and a list of items. **Sessions are private by default** — only the creator and whoever they explicitly invite can see or access a session (not just "anyone with the link," and not visible to every allowlisted teammate). Inviting someone requires their email to already be on the team's global allowlist. A non-member hitting a session's URL or API gets a 404, not a 403, so a session's existence isn't leaked to people not on it.

### Auth — username/password + allowlist (not Google OAuth)
Real auth: bcrypt-hashed passwords, HMAC-signed database-backed session cookies, an email allowlist that fails closed (empty allowlist = nobody gets in). No password-reset flow exists (deliberately out of scope for a scheme that's meant to be temporary). Every place that cares "who is this request from" reads it through one function (`auth.UserEmail`), so swapping in real Google OAuth later is isolated to the auth package and the login screen — it won't touch session/item/score/comment logic.

### Rubric scoring + disagreement flagging
Default rubric: Retrieval Quality (1–5), Course-Scope Adherence (1–5), Safety/Appropriateness (pass/fail) — configurable per session from the create form (any number of 1–N scale and pass/fail dimensions, plus the threshold), validated on the server too. Each reviewer's score is saved (one per reviewer per item; resubmitting overwrites, doesn't duplicate) and broadcast live to everyone connected. When 2+ reviewers' scores differ by at least the session's disagreement threshold (default 2 on a scale dimension, or any split verdict on pass/fail), the item is flagged "Needs discussion" for everyone, with a filter to jump straight to flagged items.

### Discussed state
Any member can mark a flagged item discussed, or reopen it. It's stored on the item, separate from the computed flag: scores, the flag, and the disagreeing dimensions are never changed by it, so the real spread survives into the export. The record keeps who marked it and when, plus the latest reopen (who, when, and whether it was manual or caused by a new disagreement). A score that makes a dimension disagree that wasn't disagreeing just before reopens the item automatically. Covered by unit tests and HTTP integration tests against a real MongoDB. The session view shows it in the room panel, with Mark discussed and Reopen.

### Blind scoring
A per-session setting, on by default for a new session (untick it in the create form, or send `"blind": false`; sessions created before the default changed keep their setting), or toggled later by the creator until the first score lands (then it's locked). In a blind session each item is sealed for a member until they've scored it: other reviewers' scores, the disagreement flag, the Discussed state and the comments are left out by the server, in REST responses and in live WebSocket updates alike, so nothing hidden ever reaches the browser. Members still see who has scored and when. Commenting on an item or changing its Discussed state needs your own score on it first, and export needs your score on every item. The redaction rules live in `internal/blind` (pure, unit-tested); HTTP and WebSocket integration tests check them against a real MongoDB. The session view shows a "Blind until you score" badge, keeps the room sealed until you score, and gives the creator the switch in the Members popover while it's still allowed.

### Live presence + comments
A WebSocket hub (one per active session) tracks who's viewing which item and pushes every score/comment update to all connected clients within milliseconds. Messages missed while a connection was down aren't replayed; when the socket comes back the session view reloads over REST, so "Live" is true again. REST stays the single source of truth throughout, the WebSocket is a live-push convenience layered on top, never a correctness dependency. New items and newly invited members reach everyone with the session open, too. Comment threads work the same way: post a comment, it appears instantly for every connected reviewer, oldest first.

### Item upload
Items (question, retrieved context, generated answer — matching a research harness's output format) upload via JSON or CSV batch, appended to whatever's already in the session (re-uploading doesn't clobber existing items).

### Export
Download a full session as JSON (everything, nested — items with their scores and comments) or CSV (one row per item×reviewer score, a column per rubric dimension, opens directly in a spreadsheet — comments are JSON-only since a discussion thread has no natural per-row shape). Both include each item's discussed state. In a blind session, a member can export once they've scored every item.

### Dashboard
The landing page is computed from live data (no fabricated numbers, no separate data store for it):
- **One line across everything**: total items and sessions, and the share of items with two or more scores that sit within the threshold. Each other count appears once, beside the list it counts
- **A ledger of every session**: name, creator, last score, members, how many items are left for you, open disagreements, and a strip with one cell per item (filled orange for an open disagreement, violet outline for yours to score, orange outline for discussed, a small grey bar for settled). Sessions waiting on you come first
- **Open disagreements across sessions**, worst first, each with the dimension that's furthest apart drawn on a short axis, linking straight to the item
- **Next to score**: the first few items you haven't scored, linking to each
- **Where the room splits**: flagged items by dimension across all your sessions, open and discussed
- **New session** opens an inline form (name, plus rubric, threshold and blind scoring) and takes you to the new session; with no sessions yet the form starts open
- The sidebar rail lists your sessions (those with items left for you or open disagreements first, empty ones last, each with how many items you have left and a progress line) and, away from the dashboard, the sessions with open disagreements, from the same computation as the dashboard so they can't drift apart; it folds to icons by default up to 1180px wide (and always on a phone) unless you've opened it yourself, and folded it shows two counts apart: items to score in violet, open disagreements in orange

### Design
The interface is designed around a "Full Score" direction: each rubric dimension drawn as a staff with every reviewer's mark on it, and a burnt-orange bracket where the spread passes the threshold. The design system (tokens, type, components, and the rules for using them) is written up in `DESIGN.md`; the original direction is in `.impeccable/surfaces/frontend-src-app-jsx.md`.
- **Done: visual system and frame.** Paper ground, ink, an indigo rail; violet means "you" and selection only, burnt orange means disagreement only, green only Live, red only errors. Hairline rules instead of shadows, no gradients, 6px controls. Motion is reserved for state changes; the old page-enter, staggered-entrance and pop-in animations are gone. Every page shares one sticky page bar (crumb, title, status, your progress, page controls).
- **Done: the session view.** Three columns: the item list (filters for All / To score / Needs discussion / Discussed, each row with its number, where it stands and a small glyph of the spread per dimension), the item set for reading (question, retrieved context and answer in Source Serif, then the discussion; below 1180px the discussion comes after the room), and "The room": one staff per dimension with every reviewer's mark, a burnt-orange bracket on any dimension past the threshold, the Needs discussion / Discussed / Reopened state with Mark discussed and Reopen, and your score pinned underneath. Your unsaved marks show as hollow rings that move as you score. Scales up to 7 get a labelled line per value; longer scales a ruled axis. An Overview tab lays every item against every dimension, largest disagreement first. In a blind session the room stays sealed (who has scored, nothing else) until you submit, then everyone's marks land. Keyboard: J/K to move (or the arrow keys, Home and End while you're in the item list, which is a single Tab stop), number keys and P/F to score, Enter to submit and go to the next item you haven't scored (in a blind session, the Enter that unseals other reviewers' marks stays so you see them, and the next Enter moves on; a held Enter only counts once; Shift+Enter to stay; on an item whose saved score you haven't changed, Enter just moves on, and once everything is scored it opens the Overview), C to comment, ⌘/Ctrl+Enter to post, ? for the list (grouped under Move, Score, Discuss and Help). Members, invites, the rubric and the creator's blind switch live in a Members popover; export in an Export menu. The pure logic behind it is in `lib/room.js`, unit-tested with `npm test`.
- **Done: finishing and discussing.** Once you've scored every item in a session, your progress line in the page bar and the rail ends in a final barline, and on the visit where you score the last one the Overview says so ("You've scored all 12. The room has 8 to talk through."). The browser tab carries your progress ("Red-Team Batch · Safety · 5 left · Consensus"). In the discussion, each comment on a split item shows its author's current score on the split dimensions, and an empty comment box on a flagged item names the split and asks why you scored as you did. An empty session shows what a batch looks like, with a sample to copy, and a JSON or CSV file can be dropped anywhere on a session to add it.
- **Done: the dashboard.** Described above under Dashboard. The view model is in `lib/dashboard.js`, unit-tested.
- **Done: the login screen.** An indigo panel on the left draws the app's own notation, two staves with three reviewers' marks (one in unison, one split past the threshold and bracketed), beside a plain form: a Log in / Sign up switch, email and password, and an 8-character hint on sign-up. Errors say what went wrong and what to do (wrong password, email not on the approved list, account already exists). Below 860px the panel drops and a small logo heads the form. The old animated blobs are gone, along with the last legacy colour aliases and the gradient loading shimmer (loading placeholders are now flat and pulse).
- **Done: audit and polish.** Below 1180px wide the room follows the item's text, the discussion comes after the room, and your score stays pinned to the bottom of the screen. Quiet text meets 4.5:1 contrast everywhere (on the rail too, including a hovered or open row), every colour is a named token (the avatar hues and white on filled controls included), and with reduced motion turned on nothing moves or draws itself (marks and brackets fade in instead). Server errors read as sentences, a lost connection says so, and a session you can't open explains why. Screen readers hear each submit and the next item, and a "Skip to your score" link jumps past the item list. A fresh design critique scored 28/40, up from 18/40 before the redesign. A later polish pass: a long session name ends in an ellipsis instead of pushing the page controls off-screen, long URLs in items and comments wrap on a phone, item-list questions get two lines below 1440px, a crowd of identical scores stays inside its Overview row, and an item only one reviewer has scored reads "Waiting on others" rather than "Settled". A frontend audit then fixed the rest: the session catches up after a dropped connection; on short screens (a phone on its side, a laptop zoomed to 200%) the score dock stops pinning so the item stays readable; with large text the page bar's controls move to a second line instead of hiding the title; a popover closes once keyboard focus moves past it; "Skip to content" and "Skip to your score" are the first stops on every page; and the rail and dashboard share their figures, fetching a session again only when it changes or after 30 seconds (a return to the dashboard went from 57 requests to 1).
- **Done: motion.** Motion only marks things that happen: a reviewer's mark lands (scaling up and settling) when their score arrives, slides when they change it, and the disagreement bracket draws itself when a spread passes the threshold, stretches as it changes and fades when it closes. Opening or moving between items is instant, with no replayed entrances, and nothing you do from the keyboard animates: the selected row, the score you pick and your unsaved ring change at once. The blind reveal is the one authored moment: your mark lands first, the room's marks follow in column order, then the bracket draws. Flags, the Discussed stamp, incoming comments and presence ease in; the staves slide when the flag above them changes; a row flashes at most once every two seconds however many live updates arrive. Popovers and the shortcuts dialog fade in and out, controls give slightly when pressed, and the rail's labels fade in as it opens. All in CSS and the Web Animations API, with no animation library; reduced motion turns every movement into a fade. Measured in the browser at 60fps with no long tasks during the reveal, the rail folding and popovers. Presence was checked with two reviewers signed in at once: a reviewer appears once however many tabs they have open, in a fixed order (the server's list comes unordered, which used to shuffle the badges and replay their fade), arrives with a single fade and leaves at once.
- Real logo asset and favicon, unchanged.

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
│   │   ├── discussion/  # Discussed state rules (pure, unit-tested)
│   │   ├── blind/       # blind-session visibility rules (pure, unit-tested)
│   │   ├── export/      # JSON/CSV rendering (pure, unit-tested)
│   │   ├── ws/           # WebSocket hub: connections, presence, broadcast
│   │   └── handlers/      # REST endpoints, including membership.go (session access control)
│   └── Dockerfile
├── frontend/
│   └── src/
│       ├── components/   # AuthForm, Dashboard, SessionOptions, Sidebar, PageBar, SessionView,
│       │                 # CommentThread, PresenceIndicator, Logo
│       ├── components/session/  # the session view's parts: ItemList, Reading, Room, Staff,
│       │                        # ScoreDock, Overview, MiniAxis, MembersPanel, Popover
│       ├── lib/room.js   # session view logic: spreads, filters, ordering, staff layout (tested)
│       ├── lib/stats.js  # loads every session's items and scores; the rail's summary
│       ├── lib/dashboard.js  # the dashboard's view model (tested)
│       ├── lib/sessionOptions.js  # create-form rubric/threshold/blind state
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
