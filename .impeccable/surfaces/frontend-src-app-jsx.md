---
version: 1
slug: "frontend-src-app-jsx"
primary_target: "frontend/src/App.jsx"
related_targets: ["frontend/src/components/Sidebar.jsx","frontend/src/components/SessionView.jsx","frontend/src/components/Dashboard.jsx","frontend/src/components/AuthForm.jsx","frontend/src/index.css"]
---

# Consensus app: Full Score

## Scope and mode

Operate. The authenticated app: frame (rail and page header), session view (Scoring view plus an Overview tab), dashboard, and login. Built in order: system and frame, session view, dashboard, login, then audit, polish and re-critique.

## Audience, job, constraints

Reviewers on a small research team scoring a batch (usually under 30 items) together, usually 2 to 4 reviewers and sometimes 10 or more, on desktop. Job: score fast, see where the room disagrees, talk it through, export. Disagreement is the signal. Blind sessions seal an item until you score it. Logo, favicon and the violet/indigo family are fixed. All existing behaviour is kept.

## Direction contract

THESIS: Every rubric dimension is a staff and every reviewer a mark on it; agreement reads as unison and a spread past the threshold gets a burnt-orange bracket drawn to scale. Refuses the category default of stat cards, pill tags and a table of statuses.

OWN-WORLD: Indigo rail (#1e1b4b) beside a near-white paper ground (#fbfbfd), ink #17152b, hairline rules, staff lines #c9c7d6. Violet #7c3aed means "you" and selection only; burnt orange #c2410c means disagreement only; green only for Live, red only for errors. Public Sans with tabular figures for everything you operate; Source Serif 4 for question, context and answer. Square-cornered rehearsal-number boxes, 6px controls, no shadows, no gradients.

STORY: A reviewer opens a session, sees their queue and the open disagreements in the rail, reads one item in the serif column, scores it with the keyboard, and sees their mark land beside the room's. They trust that what is shown is true and that sealed items stay sealed.

FIRST VIEWPORT: Rail left (232px): brand, your queue with per-session progress, open disagreements, you. Page header (58px): crumb, title, Live, Blind, your progress, members, export. Work area: item list 330px, reading column, "The room" panel 430px with staves and the pinned score dock; Enter submits and moves on.

FORM: Full Score, assigned, first on the ordered list. seed:88647b4821648b21. Signature move: reviewer marks landing on dimension staves with the disagreement bracket drawing between them.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

Your mark landing on the staff next to the others when you submit, and the bracket drawing itself when the gap passes the threshold.

## Raises kept from the declined challengers

- Exact geometry (Construction Grid): marks sit at true scale positions; nothing is placed by eye.
- Each fact once (Agreement Plot): a score, count or flag appears in one place per view.
- Focus is a real state (Agreement Plot): keyboard focus is drawn as deliberately as selection.
- States stamp, never erase (Construction Grid): Discussed, sealed and reopened are marked on the item; nothing disappears.
- Disagreement reads without colour: the bracket's shape and the delta text carry it, not hue alone.

## Unresolved

- Finish review and DESIGN.md run after the last surface (login), at the audit step, so the reviewer judges the whole world rather than a frame around old pages.
