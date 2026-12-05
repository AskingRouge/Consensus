// Pure helpers behind the session view: what each reviewer gave on each
// dimension, where an item stands for you, how items sort and filter, and
// the geometry of a dimension's staff. No React and no DOM, so they run
// under `node --test`.

// shortDim names a dimension briefly for dense places (list rows):
// "Course-Scope Adherence" -> "course-scope", "Safety/Appropriateness" ->
// "safety".
export function shortDim(name) {
  const first = name.trim().split(/[\s/]+/)[0] || name
  return first.toLowerCase()
}

// dimLabel is a dimension's first word as written, for labels beside a
// value: "Course-Scope Adherence" -> "Course-Scope".
export function dimLabel(name) {
  return name.trim().split(/[\s/]+/)[0] || name
}

// formatValue writes one score the way the dock shows it: a number, or
// Pass / Fail.
export function formatValue(dim, value) {
  if (dim.type === 'pass_fail') return value === 1 ? 'Pass' : 'Fail'
  return formatNumber(value)
}

// scoresOn picks one reviewer's visible values on the given dimensions,
// in rubric order: [{ dim, value }]. Hidden scores and dimensions they
// haven't scored are left out.
export function scoresOn(dims, itemScores, email) {
  const score = itemScores.find((s) => s.reviewer_email === email && !s.hidden)
  if (!score) return []
  return dims
    .filter((d) => score.rubric_scores?.[d.name] !== undefined)
    .map((d) => ({ dim: d, value: score.rubric_scores[d.name] }))
}

// splitPrompt is the empty discussion box's prompt on an item the room is
// split on: it names the split and asks for your reasoning (or, if you
// haven't scored it, where you'd put it). Null when nothing is split.
export function splitPrompt(dims, itemScores, you) {
  if (!dims.length) return null
  const yours = scoresOn(dims, itemScores, you)
  if (dims.length > 1) {
    const named = dims.length === 2 ? `${dims[0].name} and ${dims[1].name}` : `${dims.length} dimensions`
    return `${named} are split. ${yours.length ? 'Say why you scored them as you did.' : 'Say where you’d put them.'}`
  }
  const dim = dims[0]
  const values = itemScores
    .filter((s) => !s.hidden && s.rubric_scores?.[dim.name] !== undefined)
    .map((s) => s.rubric_scores[dim.name])
  let split
  if (dim.type === 'pass_fail') split = `${dim.name} is split between pass and fail.`
  else if (values.length)
    split = `${dim.name} is split, ${formatNumber(Math.min(...values))} to ${formatNumber(Math.max(...values))}.`
  else split = `${dim.name} is split.`
  if (!yours.length) return `${split} Say where you’d put it.`
  const mine = yours[0].value
  return dim.type === 'pass_fail'
    ? `${split} Say why you marked it ${mine === 1 ? 'pass' : 'fail'}.`
    : `${split} Say why you gave it ${formatNumber(mine)}.`
}

export function initials(email) {
  return email.split('@')[0].slice(0, 2).toUpperCase()
}

// readDimension collects every visible mark on one dimension of one item.
// `over` comes from the server's flag (disagreeing_dimensions), so the
// screen and the export never disagree about what crossed the threshold.
export function readDimension(dim, itemScores, disagreeing = []) {
  const marks = []
  for (const s of itemScores) {
    if (s.hidden || !s.rubric_scores) continue
    const value = s.rubric_scores[dim.name]
    if (value === undefined) continue
    marks.push({ email: s.reviewer_email, value })
  }
  if (marks.length === 0) return { marks, count: 0, min: null, max: null, spread: null, over: false, unison: false }
  const values = marks.map((m) => m.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  return {
    marks,
    count: marks.length,
    min,
    max,
    spread: max - min,
    over: disagreeing.includes(dim.name),
    unison: marks.length > 1 && max === min,
    pass: dim.type === 'pass_fail' ? values.filter((v) => v === 1).length : undefined,
    fail: dim.type === 'pass_fail' ? values.filter((v) => v === 0).length : undefined,
  }
}

// deltaLabel is the short reading of a dimension: "Δ3", "split 2 : 1",
// "unison", or "" with fewer than two marks.
export function deltaLabel(dim, reading) {
  if (reading.count < 2) return ''
  if (dim.type === 'pass_fail') {
    return reading.spread === 0 ? 'unison' : `split ${reading.pass} : ${reading.fail}`
  }
  return reading.spread === 0 ? 'unison' : `Δ${formatNumber(reading.spread)}`
}

export function formatNumber(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

// itemState is where one item stands for you.
export function itemState(item, itemScores, you) {
  const mine = itemScores.find((s) => s.reviewer_email === you) || null
  const discussed = item.discussion?.status === 'discussed'
  return {
    mine,
    scoredCount: itemScores.length,
    sealed: Boolean(item.results_hidden),
    discussed,
    reopened: item.discussion?.status === 'reopened',
    needsDiscussion: Boolean(item.flagged) && !discussed,
  }
}

export const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'to-score', label: 'To score' },
  { id: 'needs-discussion', label: 'Needs discussion' },
  { id: 'discussed', label: 'Discussed' },
]

export function matchesFilter(filter, state) {
  switch (filter) {
    case 'to-score':
      return !state.mine
    case 'needs-discussion':
      return state.needsDiscussion
    case 'discussed':
      return state.discussed
    default:
      return true
  }
}

// disagreementWeight ranks an item for the Overview: its widest spread on
// any dimension as a share of that dimension's range (a pass/fail split
// counts as the full range). Items with fewer than two visible marks on
// every dimension, and sealed items, rank last (-1).
export function disagreementWeight(item, itemScores, rubric) {
  if (item.results_hidden) return -1
  let weight = -1
  for (const dim of rubric) {
    const r = readDimension(dim, itemScores, item.disagreeing_dimensions)
    if (r.count < 2) continue
    const range = dim.type === 'pass_fail' ? 1 : Math.max(1, dim.scale_max - 1)
    weight = Math.max(weight, r.spread / range)
  }
  return weight
}

// overviewOrder sorts items largest disagreement first; flagged items
// before unflagged at the same weight, then list order.
export function overviewOrder(items, scoresByItem, rubric) {
  return items
    .map((item) => ({ item, weight: disagreementWeight(item, scoresByItem[item.id] || [], rubric) }))
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        Number(b.item.flagged) - Number(a.item.flagged) ||
        a.item.order_index - b.item.order_index,
    )
    .map((e) => e.item)
}

// nextUnscored is the next item after currentId (wrapping round) that you
// haven't scored, or null when there is none.
export function nextUnscored(items, currentId, isScored) {
  const start = items.findIndex((i) => i.id === currentId)
  for (let step = 1; step <= items.length; step++) {
    const item = items[(start + step + items.length) % items.length]
    if (item.id !== currentId && !isScored(item.id)) return item
  }
  return null
}

// orderMarks puts your mark first, then everyone else alphabetically, so
// a reviewer keeps the same column on every staff.
export function orderMarks(marks, you) {
  return [...marks].sort((a, b) => {
    if (a.email === you) return -1
    if (b.email === you) return 1
    return a.email.localeCompare(b.email)
  })
}

// staffGeometry lays out one dimension's staff in a viewBox `width` wide
// for `columns` reviewer columns. A 1-5 scale gets five lines, one per
// value; up to 7 values still get a line each; longer scales become a
// ruled axis: top and bottom lines with a tick per value.
export function staffGeometry(dim, columns, width = 380) {
  const left = 46
  const right = width - 10
  const top = 10
  const passFail = dim.type === 'pass_fail'
  const max = passFail ? 1 : dim.scale_max
  const minValue = passFail ? 0 : 1
  const steps = max - minValue
  const height = passFail ? 24 : steps <= 6 ? steps * 12 : Math.min(84, Math.max(56, steps * 6))
  const y = (v) => top + ((max - v) / steps) * height
  const values = []
  for (let v = max; v >= minValue; v--) values.push(v)
  const ruled = !passFail && steps > 6
  const lines = ruled ? [max, minValue] : values
  const ticks = ruled ? values : []
  const labels = passFail
    ? [
        { value: 1, text: 'Pass' },
        { value: 0, text: 'Fail' },
      ]
    : ruled
      ? [max, Math.round((max + minValue) / 2), minValue].map((v) => ({ value: v, text: String(v) }))
      : // Every line gets its number, so a mark reads as a value without counting.
        values.map((v) => ({ value: v, text: String(v) }))
  const n = Math.max(1, columns)
  const span = right - left - 20
  const pitch = span / n
  const xs = Array.from({ length: n }, (_, i) => left + 20 + pitch * (i + 0.5))
  const r = pitch >= 30 ? 7 : pitch >= 18 ? 5.5 : 4
  return {
    width,
    left,
    right,
    top,
    height,
    total: top + height + (pitch >= 24 ? 21 : 10),
    y,
    lines,
    ticks,
    labels,
    xs,
    r,
    showLabels: pitch >= 24,
    bracketX: left - 2,
  }
}

// digitInput turns number-key presses into a score. Scales up to 9 take
// one key. Longer scales let a second digit follow within the window
// ("1" then "0" is 10); otherwise the first digit stands.
export function digitInput(prev, digit, max, now, windowMs = 600) {
  if (max <= 9) {
    return digit >= 1 && digit <= max ? { value: digit, pending: null } : { value: null, pending: null }
  }
  if (prev && now - prev.at <= windowMs) {
    const combined = prev.digit * 10 + digit
    if (combined <= max) return { value: combined, pending: null }
  }
  if (digit === 0) return { value: null, pending: null }
  const couldGrow = digit * 10 <= max
  return { value: digit, pending: couldGrow ? { digit, at: now } : null }
}

// orderPresence puts a presence snapshot in a fixed order (by email).
// The server lists connections in no particular order, and a badge that
// changes places is taken out of the page and put back, which replays its
// arrival fade: sorted, only someone actually arriving fades in.
export function orderPresence(entries) {
  return [...(entries || [])].sort((a, b) =>
    a.reviewer_email < b.reviewer_email ? -1 : a.reviewer_email > b.reviewer_email ? 1 : 0,
  )
}

// uniqueViewers lists the other reviewers on an item, once each (someone
// with the item open in two tabs is still one person here).
export function uniqueViewers(presence, itemId, you) {
  const seen = new Set()
  return presence.filter((p) => {
    if (p.item_id !== itemId || p.reviewer_email === you || seen.has(p.reviewer_email)) return false
    seen.add(p.reviewer_email)
    return true
  })
}
