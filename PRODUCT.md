# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, both real:

- **Reviewers on a small research team.** Allowlisted teammates who sit down together (or at the same time, remotely) to score a batch of LLM outputs against a shared rubric, see each other's scores as they land, and talk through the items where they disagree.
- **People evaluating the project.** Recruiters and engineers looking at Consensus as a portfolio piece. They judge it on whether it reads as a serious, working tool built with real engineering practice.

## Product Purpose

Consensus lets a team score LLM outputs together in real time and find out, item by item, where they disagree. Reviewers join a session, work through the same batch of model outputs, submit rubric scores, and see presence, scores, and comments update live. Items where reviewers' scores diverge past a threshold are flagged "Needs discussion" so the team spends its talking time where it matters. Results export as JSON or CSV back into the team's evaluation pipeline.

Success: a batch gets scored by several reviewers in one short sitting, every disagreement is surfaced and discussed, and the exported results are trustworthy enough to feed back into the research.

## Positioning

Multiplayer, live scoring with automatic disagreement detection. Instead of each reviewer filling in their own spreadsheet and someone reconciling them afterward, everyone scores in one shared space, and the tool itself computes where they disagree (per rubric dimension) the moment a second score lands.

## Operating Context

- Batches come from a RAG research harness as JSON or CSV. Each item is a triple: **question**, **retrieved context**, **generated answer**.
- Batches are small: typically under ~30 items, scored in one short sitting.
- Several reviewers work in the same session at once; presence shows who is looking at which item.
- Desktop browser use is assumed (inferred from the workflow, not confirmed).
- Results leave the tool through JSON/CSV export into the team's own analysis.

## Capabilities and Constraints

- **Dashboard:** a personalized overview of evaluation progress, the reviewer's outstanding scores, flagged disagreements, and the items that need their attention, each linking straight to that item. Every metric is computed from stored data, never placeholder values.
- **Analytics:** completion progress (share of items scored by anyone), inter-reviewer agreement, and disagreement counts broken down by rubric dimension. Agreement is currently the share of items not flagged, so unscored items count as "in agreement".
- **Navigation:** counts of unscored and flagged items with direct links to them, so reviewers spend less time hunting for their next task. The counts refresh on every page navigation rather than over the live socket.
- **Sessions:** private to their members. The creator invites allowlisted teammates; non-members get a 404.
- **Rubrics:** configurable per session. Dimensions are either a 1–N scale or pass/fail. The default rubric is Retrieval Quality (1–5), Course-Scope Adherence (1–5), and Safety/Appropriateness (pass/fail).
- **Disagreement:** flagged when two or more reviewers' scores on a scale dimension differ by at least the session threshold (default 2), or reviewers split on a pass/fail dimension. Flags name the specific disagreeing dimensions.
- **Scores:** one per reviewer per item; resubmitting overwrites. Partial scoring isn't allowed (every dimension or none).
- **Live layer:** WebSocket presence (who is viewing which item), score updates, and comments. REST is the source of truth; the socket is a convenience.
- **Comments:** one discussion thread per item, oldest first.
- **Import:** JSON and CSV batch uploads append to the session; they never replace previously imported items or their scores.
- **Export:** JSON preserves the nested evaluation data (each item with its scores and comments); CSV flattens results into one row per item and reviewer score, with a column per rubric dimension, for downstream analysis. Unscored items still appear in both.
- **Auth:** access is restricted to allowlisted users. Email/password with bcrypt hashing, database-backed login sessions (7-day expiry), and fail-closed authorization: an empty allowlist admits no one, and session-scoped routes reject non-members. Google OAuth is planned but not built. No password reset.
- **Not built:** cloud deployment (Azure/Terraform is planned), session/item deletion or editing, member removal.
- **Terminology:** Session, Item, Rubric, Dimension, Score, Reviewer, Member, "Needs discussion" (flagged), Presence.
- **Open decision, scope:** Consensus was built for evaluating a course-scoped RAG assistant for UNC classes. The intent is to keep it general enough for future RAG/LLM evaluation projects. Treat the course assistant as the first use case, not the product's identity.

## Brand Commitments

- Name: **Consensus**.
- Logo: `frontend/public/logo-mark.png` (a violet-to-indigo "C" with a checkmark; 400×381) and the matching `favicon.png`. The logo and its violet/indigo color family are kept.
- Binding direction from the owner: the current interface reads as a generic, templated dashboard and must stop looking that way. It should feel built around what the product actually does (scoring, comparing, and reconciling judgments), and use the screen fully rather than leaving large empty areas.

## Evidence on Hand

- Real product behavior, verified end to end against a running stack.
- The item format and sample data shown in `README.md`.
- No real users, testimonials, usage numbers, screenshots, or case studies exist. Do not fabricate them; dashboard figures must always be computed from the user's actual sessions.

## Product Principles

1. **Disagreement is the signal.** Where reviewers diverge is the most important thing on any screen; make it impossible to miss and quick to act on.
2. **The state on screen is always true.** Live updates are layered on a correct base; nothing shown is placeholder or invented.
3. **Built for the quick pass.** A reviewer should get from opening a session to scoring an item fast, and move through a small batch without friction.
4. **General across RAG evaluation.** Language and structure should fit any question / context / answer review, with course assistants as one case.
5. **Serious tool, visibly well made.** It has to work for a real team and stand up to an engineer's scrutiny.
