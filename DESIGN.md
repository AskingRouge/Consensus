---
name: Consensus
description: Live, multiplayer rubric scoring where every disagreement is drawn to scale.
colors:
  paper: "#fbfbfd"
  surface: "#ffffff"
  sunken: "#f4f3f8"
  ink: "#17152b"
  ink-2: "#55526b"
  ink-3: "#6e6b83"
  ink-reading: "#3a3750"
  ink-hover: "#2c2848"
  ink-press: "#000000"
  scrim: "rgba(23, 21, 43, 0.28)"
  on-fill: "#ffffff"
  on-fill-wash: "rgba(255, 255, 255, 0.12)"
  on-fill-line: "rgba(255, 255, 255, 0.24)"
  on-fill-line-strong: "rgba(255, 255, 255, 0.45)"
  staff: "#c9c7d6"
  staff-strong: "#b9b6c9"
  rule: "#e6e4ee"
  rule-soft: "#f0eff5"
  control-border: "#d6d3e4"
  rail: "#1e1b4b"
  rail-raised: "#2e2a6b"
  rail-track: "#3a3680"
  rail-ink: "#ffffff"
  rail-ink-2: "#c7c4ec"
  rail-ink-3: "#9c98ca"
  rail-you: "#a78bfa"
  rail-pencil: "#fdba74"
  rail-focus: "#c4b5fd"
  rail-hover: "rgba(255, 255, 255, 0.06)"
  rail-hover-strong: "rgba(255, 255, 255, 0.08)"
  rail-hover-line: "rgba(255, 255, 255, 0.28)"
  you: "#7c3aed"
  you-strong: "#6d28d9"
  you-tint: "#f4f0ff"
  you-tint-2: "#ebe4ff"
  you-ink: "#4c1d95"
  you-ring: "rgba(124, 58, 237, 0.16)"
  pencil: "#c2410c"
  pencil-ink: "#9a3412"
  pencil-tint: "#fff4ec"
  pencil-line: "#f0b892"
  pencil-faded: "#e8b394"
  live: "#15803d"
  live-tint: "#e9f7ee"
  live-line: "#bfe3cb"
  error: "#b91c1c"
  error-tint: "#fdeeee"
  error-line: "#f2c9c9"
  avatar-1: "#2f6690"
  avatar-2: "#1f7a8c"
  avatar-3: "#56607a"
  avatar-4: "#8c4f6a"
  avatar-5: "#2e7da8"
typography:
  question:
    fontFamily: "Source Serif 4 Variable, Georgia, Times New Roman, serif"
    fontSize: "clamp(1.5rem, 1.1rem + 1vw, 1.875rem)"
    fontWeight: 600
    lineHeight: 1.22
    letterSpacing: "-0.01em"
  login-line:
    fontFamily: "Source Serif 4 Variable, Georgia, Times New Roman, serif"
    fontSize: "clamp(1.375rem, 1rem + 1vw, 1.75rem)"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  reading:
    fontFamily: "Source Serif 4 Variable, Georgia, Times New Roman, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  headline:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  section:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  control:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "tnum"
  label:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "tnum"
  notation:
    fontFamily: "Public Sans Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "tnum"
rounded:
  tag: "2px"
  key: "4px"
  control: "6px"
  panel: "8px"
  round: "50%"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  rail: "232px"
  rail-collapsed: "64px"
  bar: "58px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-secondary-hover:
    backgroundColor: "{colors.sunken}"
  button-text:
    textColor: "{colors.ink-2}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  tag:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "0 9px"
    height: "22px"
  tag-live:
    textColor: "{colors.live}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "0 9px"
    height: "22px"
  rehearsal-number:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    width: "26px"
    height: "22px"
  rehearsal-number-selected:
    backgroundColor: "{colors.you}"
    textColor: "{colors.surface}"
  dock-key:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "32px"
  dock-key-on:
    backgroundColor: "{colors.you}"
    textColor: "{colors.surface}"
  filter-tab-on:
    backgroundColor: "{colors.you-tint-2}"
    textColor: "{colors.you-ink}"
    typography: "{typography.label}"
    height: "26px"
  flag:
    backgroundColor: "{colors.pencil-tint}"
    textColor: "{colors.pencil-ink}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  rail-link-active:
    backgroundColor: "{colors.rail-raised}"
    textColor: "{colors.rail-ink}"
    rounded: "{rounded.control}"
    height: "34px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "16px 24px 24px"
---

# Design System: Consensus

## Overview

**Creative North Star: "Full Score"**

Every rubric dimension is a staff and every reviewer is a mark on it. When the room agrees, the marks sit level like a unison chord; when the spread on a dimension reaches the session threshold, a burnt-orange bracket draws itself between the lowest and highest mark, to scale. The rest of the interface is the score's paper: a near-white ground, dark ink, hairline rules, and an indigo rail down the left that holds your queue and the open disagreements.

The system is dense and operational. It is built for a small team scoring a batch of under thirty items in one sitting, on a desktop, mostly from the keyboard. Colour is rationed so it can carry meaning: four hues each mean exactly one thing, and everything else is ink on paper. The material being judged (question, retrieved context, generated answer) is set in a serif reading column; everything you operate is set in Public Sans with tabular figures, so numbers line up and never jitter.

It refuses the generic dashboard: no stat cards, no hero numbers, no rounded pill chips, no status table where a picture of the spread would do. Geometry is exact (marks sit at true scale positions, nothing placed by eye), each fact appears once per view, and states are stamped onto items rather than erased.

**Key Characteristics:**
- Paper ground, ink text, hairline rules; depth from tone and lines, not shadows.
- Four meaning colours, one meaning each: violet is you, burnt orange is disagreement, green is Live, red is an error.
- Staves, marks and brackets as the signature notation, repeated at three sizes (staff, mini-axis, item-list glyph).
- Square rehearsal-number boxes and 2px square tags; 6px controls; 8px panels.
- Motion only when state changes; reduced motion fades instead of moving.

## Colors

A cool, near-neutral violet-grey paper and ink system with an indigo rail, and four saturated hues reserved for meaning.

### Primary
- **You Violet** (`you`): you and your selection, nothing else. Your mark on a staff, your selected item's number box, the pressed score key, the active filter tab, your progress bar, the focus ring, the caret, the text selection tint. 5.7:1 on white, and white on violet is 5.7:1. `you-strong` (6.9:1 on paper) is the text and link form; `you-ink` on `you-tint-2` (8.9:1) is the active-filter form; `you-tint` is the selected row and active dock row.
- **Rail Violet** (`rail-you`): the same meaning on the indigo rail (5.9:1 on `rail`): your progress, your "to score" badge, your mark on the login specimen.

### Secondary
- **Burnt Orange Pencil** (`pencil`): disagreement only. The bracket, the over-threshold delta text, the open-item cell, the flag's border, the item-list glyph stroke when a dimension is over. 5.2:1 on white, 4.8:1 on `pencil-tint`. `pencil-ink` (6.8:1 on `pencil-tint`) is the flag's body text. `pencil-faded` is a bracket that has been discussed: it stays as a record but steps back.
- **Rail Orange** (`rail-pencil`): the same meaning on the rail (9.5:1 on `rail`): open-disagreement counts and the orange badge.

### Tertiary
- **Live Green** (`live`): the Live tag and the members panel's invite confirmation only. 5.0:1 on white, 4.85:1 on paper.
- **Error Red** (`error`): errors only, usually on `error-tint` with an `error-line` border (5.7:1).

### Neutral
- **Paper** (`paper`): the page ground, the item list, the score dock, the page bar.
- **Surface** (`surface`): raised working panels (the room, the dashboard side column, forms, popovers, controls).
- **Sunken** (`sunken`): hover rows, the segmented control's well, skeletons, inline code.
- **Ink** (`ink`, 17.2:1): primary text, other reviewers' marks, the primary button. **Ink 2** (`ink-2`, 7.2:1): secondary text and labels. **Ink 3** (`ink-3`): quiet text, at least 4.6:1 on every light ground including `sunken` and `you-tint`. **Reading Ink** (`ink-reading`, 11.4:1): retrieved context, one step below the answer.
- **Staff Grey** (`staff`): staff lines, mini-axis rules, the context column's left rule, settled cells. `staff-strong` is a settled item's number box and glyph.
- **Rules** (`rule`, `rule-soft`): hairlines between regions (`rule`) and between rows (`rule-soft`). `control-border` outlines buttons, inputs and score keys.
- **Indigo Rail** (`rail`, with `rail-raised` for the active link and `rail-track` for progress tracks): the left frame and the login panel. `rail-ink-2` (9.5:1) is rail text, `rail-ink-3` is quiet rail text, 4.5:1 or better on the rail, a hovered row (`rail-hover`, a 6% white wash) and the open one (`rail-raised`); `rail-focus` is the focus ring on indigo.
- **Presence hues**: reviewer avatars cycle five muted blues, teal, slate and plum (`avatar-1` to `avatar-5`; white initials at 4.5:1 or better). They identify people and carry no meaning; never borrow a meaning colour for an avatar.

### Named Rules
**The One Meaning Rule.** Violet is you or your selection; burnt orange is disagreement; green is Live; red is an error. If a new element is none of those, it is ink on paper.

**The Shape-Carries-It Rule.** Disagreement must read without colour: the bracket's shape and the delta text ("Δ 3 ≥ 2") carry it, the hue reinforces it.

## Typography

**Operating Font:** Public Sans Variable (with -apple-system, Segoe UI, Helvetica, Arial)
**Reading Font:** Source Serif 4 Variable, optical sizing (with Georgia, Times New Roman)

**Character:** A plain, sturdy grotesque for every control, label and number, set with tabular figures on `body` so every count and score aligns. A warm text serif for the material under judgement, so the thing being read is visibly different from the tool reading it.

### Hierarchy
- **Question** (`question`): the item's question at the top of the reading column, max 34ch, balanced.
- **Reading** (`reading`): retrieved context and generated answer, max 68ch, pre-wrapped. Context sits behind a `staff` rule in `ink-reading`; the answer is `ink`.
- **Login line** (`login-line`): the one serif sentence on the login panel. The only other serif in the product.
- **Headline** (`headline`, 28px): the login form's heading.
- **Title** (`title`, 18px): page-bar titles. Empty and error states use 22px (`--text-xl`).
- **Section** (`section`, 14px semibold): headings for the room, ledger, side lists, overview. The create form and dialogs use 16px.
- **Body** (`body`, 14px / 1.45, paragraphs 1.55): default text. The dashboard opens with one plain 16px `ink-2` line, not a serif sentence.
- **Control** (`control`, 13px medium): buttons, segmented control, score keys (semibold), field labels.
- **Label** (`label`, 12px): meta lines, counts, tags, delta notes, filter tabs.
- **Notation** (`notation`, 11px; reviewer initials under staves 11.5px): staff value labels, kbd caps, badges, avatar initials.

Type scale in use: 12 / 13 / 14 / 16 / 18 / 22 / 28px, plus the two serif clamps. Headings are 600 weight with -0.01em tracking (-0.02em at 28px). No uppercase, no letterspaced small caps.

### Named Rules
**The Two Voices Rule.** Serif is for what is being judged (question, context, answer) and the login line. Everything you click, read as a number, or scan as a label is Public Sans with tabular figures.

## Layout

**The frame.** An indigo rail on the left (232px open, 64px folded) and a paper work area. Every page shares one sticky page bar (58px min height, `paper`, a `rule` hairline below) carrying crumb, title, and an aside with Live/Blind tags, your progress, members, and export. When space runs short the title gives way first, ending in an ellipsis, down to 16rem; past that (large text, a narrow window) the aside's controls, which never shrink, move to a second line. The work area fills whatever height is left under the bar. Page padding is 24px horizontally in the bar.

**Session view.** Three columns at full width: the item list (`clamp(260px, 25%, 330px)`), the reading column (fluid, padded `clamp(24px, 4vw, 56px)`), and "The room" (`clamp(340px, 44%, 430px)` of the remaining width) with its staves scrolling and the score dock pinned at the bottom. The work area fills `100dvh` minus the bar; each column scrolls on its own.

**Dashboard (the desk).** A main column (ledger, dimension splits, create form) beside a sticky side column (`clamp(300px, 30%, 380px)`) on `surface` with a `rule` left border holding your next items and open disagreements.

**Login.** A two-column split: the indigo panel (`minmax(380px, 46%)`) with a live staff specimen and the serif line, and the paper form side with a 360px form.

**Spacing.** A 4px base: 4, 8, 12, 16, 24, 32, 48. Rows use 12px vertical padding with an 8px bleed for hover; sections are separated by 32 to 48px. Density is high; whitespace separates groups, hairlines separate rows.

**Responsive behaviour.**
- **≤1439px:** the page bar drops its progress track and keeps the count; item-list questions get two lines.
- **≤1180px:** the rail folds to 64px by default (your own toggle wins; it is remembered); the room stops being a column and flows under the item's text, its staves on `surface`, with the score dock sticky at the bottom; the discussion moves below the room, so reviewers' marks come before the conversation about them (in the page order too, not just visually).
- **≤1100px:** the dashboard goes single-column with the side column below; the page bar hides progress and presence; the ledger drops its reviewers column.
- **≤860px:** login drops the indigo panel and shows a small brand above the form.
- **≤760px:** the rail is always folded; the page bar wraps, its controls on their own line; the item list stacks above the reading column at 40vh; ledger rows compress to name and open count with the cell strip on its own line.
- **≤500px tall:** (a phone on its side, a laptop zoomed in) the score dock stops pinning and follows the room, so the item keeps the screen; below 760px wide the page bar stops sticking too.

## Elevation & Depth

Flat. Depth comes from three grounds (`paper`, `surface`, `sunken`) and hairline rules, never from drop shadows on resting surfaces. The room and the dashboard's side column are `surface` panels beside `paper`; hover is a `sunken` wash.

### Shadow Vocabulary
- **Popover** (`box-shadow: 0 10px 28px -12px rgba(23, 21, 43, 0.28), 0 2px 6px -2px rgba(23, 21, 43, 0.08)`): the one real shadow. Popover panels (members, export menu) and the keyboard-help dialog only.
- **Hairline insets** (`inset 0 0 0 1px` in `rule`): the pressed segment of the segmented control. Also the outlined `todo`/`discussed` cells and the stamp's double rule. These are drawn lines, not elevation.
- **Focus ring**: 2px `you` outline, 2px offset (inset -2px on rows and the dock); inputs add a 3px violet halo at 16% opacity.
- **Separation ring**: avatars carry a 2px ring in their ground colour so stacked faces stay distinct.

### Named Rules
**The One Shadow Rule.** Only something floating above the page (a popover or dialog) casts a shadow. Everything else is separated by a line or a change of ground.

## Shapes

Three corner sizes and a square. Controls (buttons, inputs, score keys, rows, menu items, flags) take 6px; panels (the create form, popovers, dialogs) take 8px; tags, rail badges and progress ends take 2px, which reads as square. Rehearsal-number boxes have no radius at all and a 1.5px ink border, like the boxed rehearsal letters in a printed score. Keyboard caps, inline code and the Discussed stamp take 4px. Circles are kept for staff marks, mini-axis dots, avatars and the Live dot. Strokes are 1px for rules, 1.5px for boxes and outlined cells, 2 to 2.2px for brackets and the draft ring.

## Components

### Buttons
Quiet, outlined, and short.
- **Shape:** 6px corners, 32px tall (36px in the dock and create form, 40px for login submit), 12px side padding, 13px medium label.
- **Primary:** `ink` fill with `on-fill` text; hover `ink-hover`; pressed `ink-press`. Used for the one committing action on a surface (Submit, Create, Sign in).
- **Secondary:** `surface` with a `control-border` hairline; hover darkens the border to `ink-3` and washes `sunken`.
- **Text:** no border, `ink-2`; hover `sunken` and `ink`.
- **Icon button:** 28px square, outlined like secondary.
- **Disabled:** 50% opacity, no hover change.

### Tags
Square word tags, never filled chips: 22px tall (18px inside ledger rows), 2px corners, a 1px hairline, 12px medium text. **Live** is `live` text with a `live-line` border and a 6px dot. **Blind** is `ink-2` on a `control-border` hairline; it is a setting, not a meaning, so it takes no colour.

### Inputs / Fields
- **Style:** `surface`, 1px `control-border`, 6px corners, 32px tall (38px on login), 14px text, `ink-3` placeholder. Field labels are 13px medium `ink-2` above the input.
- **Focus:** border turns `you` with a 3px violet halo at 16%.
- **Error:** an `error` message block on `error-tint` with an `error-line` border, 6px corners, under the field or form.

### Navigation
- **Rail:** `rail` ground. Links are 34px, 13px medium `rail-ink-2`; hover a 6% white wash; active `rail-raised` with white text. Section headings are 12px semibold `rail-ink-3`, sentence case. Each session row shows its name, an `x/y` count (orange when it has open disagreements), and a 2px violet progress line on `rail-track`.
- **Folded rail:** icons only, with two separate square badges on the icon: violet (`rail-you`) above for items left to score, orange (`rail-pencil`) below for open disagreements, both with `rail` text.
- **Segmented control (view switch):** a `sunken` well with 2px padding and 8px corners; the pressed segment is `surface` with a 1px `rule` inset hairline.
- **Filter tabs (item list):** 26px tabs with a count; the active tab is `you-tint-2` with `you-ink` text.

### The Staff (signature)
One per rubric dimension in the room. A horizontal line per score value, 12px apart, for scales of up to seven values, each line labelled with its number; longer scales become a ruled axis (top and bottom lines, a tick per value, three labels). Pass/fail is a two-line staff labelled Pass and Fail. Each reviewer has a column, in the same order on every staff, so one person's marks line up down the panel; initials sit under the columns (yours reads "You" in `you-strong`). The caption names the dimension on the left and the spread on the right: "unison", "Δ 1 · within", or "Δ 3 ≥ 2" in `pencil` when over.

### Marks and the Draft Ring
Marks are filled circles (7px radius at comfortable pitch, shrinking to 5.5 and 4 as reviewers multiply). Others' marks are `ink`; yours is `you`. While you score, your unsaved value is a hollow ring (`surface` fill, 2px `you` stroke) that slides between lines; your old saved mark fades to `you-tint-2` until you submit, when the ring fills in.

### The Bracket
A square bracket in `pencil`, 2.2px, drawn on the left of the staff from the highest mark to the lowest, only when the spread reaches the threshold. It draws itself on arrival (420ms). After the room marks the item Discussed, it stays but turns `pencil-faded`, and the caption returns to `ink-2`.

### Flag and Stamp
- **Flag:** an over-threshold item's banner above the staves: 1.5px `pencil` border, `pencil-tint` ground, `pencil-ink` text, 6px corners, with a "Mark discussed" action outlined in `pencil-line`.
- **Stamp:** once discussed, the flag is replaced by a Discussed stamp: a 4px-cornered box with a 1.5px `ink-2` border and an inner second rule, landing with a slight scale and tilt. Reopening is recorded beside it ("Reopened by ..."); nothing is erased.

### Score Dock
Your score, pinned under the staves on `paper` with a `rule` top border. A row per dimension: a 92px label and a row of equal 32px keys, one per value (two for pass/fail; a number input for long scales). The active row is `you-tint`; a chosen key fills `you` with white text and its kbd cap goes clear. Submit is the primary button with an Enter cap; Enter submits and moves to the next item. On a blind item where others have already scored, the button reads Submit & reveal and the first Enter stays so you can read the room; the hint underneath reads "Scores revealed · Enter for the next item" and the next Enter moves on. Nothing waits for the reveal to finish, a held Enter never counts twice, and a second press while the score is saving is ignored.

### Item List and Rehearsal-Number Box
Rows are a 28px number column, the question (one line, two at ≤1439px) with a 12px meta line, and a side column with presence dots and the glyph. The number box is 26×22, 1.5px `ink` border, square, on `surface`. Selected: the row goes `you-tint` and the box fills `you` with white figures. Settled items (scored, nothing open) step back: `ink-3` text, `staff-strong` box. The list is one Tab stop, the open item's row; the arrow keys, Home and End move through the rows and open the one they land on, with the usual `you` focus ring. When a score lands live, the row flashes `you-tint-2` and fades over 1.2s.

### Item-List Glyph
A 40×20 three-line staff in `rule` with one vertical stroke per dimension (3.5px, round caps) spanning that dimension's lowest to highest score. `ink-2` normally, `pencil` when over, `staff-strong` when settled. Hidden for sealed blind items.

### Mini-Axis
The overview grid's and dashboard's cell: a 112px axis in `staff` with end ticks, a 3.25px dot per reviewer (yours violet, coincident values stacked upward 4.5px apart; a stack taller than four packs tighter so it stays inside its row), a 1.8px `pencil` underline bracket across an over-threshold spread, and a 12px delta label that turns `pencil` semibold when over.

### Ledger Cell Strip
On the dashboard, each session row carries a strip of 9×14px cells, one per item, 3px apart, 1.5px corners: filled `pencil` for open disagreement, `you` outline for yours to score, faded `pencil` outline for discussed, a short `staff` bar for settled. A key above the ledger explains them once.

### Final Barline
The double bar that ends a piece of music, a 1px line and a 2.5px line 1.5px apart: it ends your progress line once you've scored every item in a session. 12px tall in `ink` after the page bar's progress bar, 8px in `rail-ink-2` after a rail row's progress line. It overhangs the line, so nothing around it moves, and it doesn't animate. On the visit where you score your last item, the Overview header says so once, on the right: the barline and "You've scored all 12. The room has 8 to talk through."

### Discussion Notes
Each comment's meta line shows its author, then (on an item the room is split on) the author's current score on the split dimensions beside a 6px mark (`ink`, yours `you`): "marcus · Retrieval 2". On a flagged item with no comments yet, the comment box's prompt names the split and asks for your reasoning: "Retrieval Quality is split, 3 to 5. Say why you gave it 3."

### Empty Session and Drop Target
An empty session is a 40rem column: what to do, the Add items button with "or drop the file anywhere on this page", then one sample item in a `surface` panel with a Copy button, and the CSV header row. A JSON or CSV file dragged over any session page draws a 2px dashed `you` frame inset 10px around the window, with a `surface` label in the middle ("Drop to add items"); the page stays visible behind it. Only drags that carry files count.

### Popovers and Dialogs
`surface`, 1px `rule` border, 8px corners, the popover shadow; panels open 6px below their trigger and slide in 4px. A panel closes on Escape, a click or tap outside, or once keyboard focus moves past it, so it never covers the control you've tabbed to. The keyboard-help dialog dims the page with `scrim` (ink at 28%) and groups its keys under Move, Score, Discuss and Help, each heading 13px semibold `ink-2`.

### Motion
State changes only. Arrivals and moves decelerate on `ease` (`cubic-bezier(0.16, 1, 0.3, 1)`); exits decelerate too, on `ease-exit` (`cubic-bezier(0.23, 1, 0.32, 1)`) in about half the time, so a closing popover is mostly gone in the first few frames instead of lingering before it leaves. Durations: `dur-exit` 100ms (popovers, the dialog, a closing bracket), `dur-fast` 140ms (button hover, press release, your unsaved ring fading out), `dur` 220ms (a flag, comment or stamp arriving, progress), `dur-move` 260ms (a mark sliding to a new value, staves making room), `dur-land` 320ms (a mark landing), `dur-draw` 420ms (a bracket drawing). No springs: on a mark this small an overshoot can't be seen, so a mark landing settles on `ease` like everything else.

**The Arrival Rule.** Only what happens moves. A mark, bracket, flag, stamp or comment that appears while its item is open has arrived and animates; the same things drawn because you opened the item, switched a filter or reloaded are simply there. Moving between items is instant.

**Keys don't animate.** What you do from the keyboard, hundreds of times a sitting, lands at once: the selected row (J, K, the arrow keys), the score key you pick and the active rubric row, and your unsaved ring. Rows change ground on hover at once too.

Named moments:
- **The reveal** (the signature). When a blind item unseals after you submit, your mark lands first; the room's marks follow from 90ms, 45ms apart in column order (compressed so a large room is down within about a third of a second); the bracket starts drawing as the last mark settles. The sealed note gives way to the flag and the staves slide to their new place. Submitting from the keyboard keeps you on the item for it; the next Enter moves on whenever you like, mid-reveal included.
- **mark-land**: a mark scales up from 40% on `ease`, 320ms. **mark-move**: a mark whose value changes slides along its column; it never re-lands.
- **bracket-draw**: the stroke draws end to end. When the spread changes the bracket stretches with it (the CSS `d` property where supported; elsewhere it redraws in place); when the spread closes it fades out.
- **stamp**: Discussed lands from 112% with a 2° tilt, 260ms, when it happens in front of you. Reopening brings the flag back with the arrival ease, and the bracket's stroke returns from `pencil-faded` to `pencil`.
- **Staves make room**: when the flag, stamp or sealed note above them changes height, the staves slide from their old place (a FLIP) instead of jumping. A slide that interrupts another carries on from where the staves are.
- **A comment arriving** opens its own space as it fades in (220ms), so the reply box below glides down rather than jumping while you may be typing in it.
- **Row flash**: a 1.2s violet wash on an item another reviewer just scored, commented on or marked, at most once every two seconds per row so a burst reads as one event.
- **Presence**: a reviewer's badge fades in where they arrive, on the item's row and in the page bar, and goes at once when they leave. Whoever is already here when you open the session is simply there. The "is here" line over the open item is drawn without motion, since it changes as you move between items.
- **Popovers** scale from 98% and drop 4px in, and fade out in 100ms, inert on the way out. **The shortcuts dialog** fades and settles in with its scrim and leaves faster.
- **Press**: buttons, score keys, segmented controls, filter tabs and rail controls give to 97% at once and ease back on release. Rows and links change ground instead.
- **The rail** animates its width; when you open it, its labels fade in behind the widening edge, and the chevron turns. On a page load or a move between pages the labels are simply there. Marks follow their staff at once while the panel changes width.
- **Loading**: placeholders keep the page's shape but only show if a load takes longer than 150ms; content that replaces a visible placeholder (the session's work area, the dashboard's ledger and side column) fades in over it, and a fast load is simply there. Errors and confirmations fade in.

Under reduced motion nothing moves, scales or draws: arrivals fade in, values and brackets jump to their new place, presses darken without shrinking, the staves don't slide, and the skeleton pulse holds still.

## Do's and Don'ts

### Do:
- **Do** use `you` only for you and your selection, `pencil` only for disagreement, `live` only for Live, `error` only for errors.
- **Do** draw disagreement as shape plus text (bracket and "Δ n ≥ threshold"), with colour as reinforcement.
- **Do** place marks at true scale positions from the staff geometry; never nudge by eye.
- **Do** show each score, count or flag once per view, beside the thing it counts.
- **Do** stamp state changes (Discussed, reopened, sealed) onto the item and keep the record visible.
- **Do** set every number in Public Sans with tabular figures, and keep serif to question, context, answer and the login line.
- **Do** separate with hairlines (`rule` between regions, `rule-soft` between rows) and grounds (`paper`, `surface`, `sunken`).
- **Do** draw keyboard focus as deliberately as selection: a 2px `you` ring (`rail-focus` on indigo).
- **Do** take every colour from a token, including white on a filled control (`on-fill`) and the avatar hues; a literal hex belongs only in the token block.
- **Do** keep the logo and favicon exactly as shipped.

### Don't:
- **Don't** put an eyebrow or kicker line above a heading, and don't use uppercase letterspaced labels.
- **Don't** use gradient fills on surfaces, buttons, text or tags. The logo keeps its own gradient, and the room's 16px scroll-edge hairline fade is the one functional exception.
- **Don't** use glass, blur or translucent panels.
- **Don't** use rounded pill chips or filled status chips; tags are square words with a hairline.
- **Don't** add hero metrics or stat cards; a count sits next to the list it counts.
- **Don't** add drop shadows to resting surfaces or segmented controls; the popover shadow is the only one.
- **Don't** animate anything that isn't a state change, and never move content under reduced motion.
- **Don't** give Blind, presence, or any new status a meaning colour it doesn't own.
