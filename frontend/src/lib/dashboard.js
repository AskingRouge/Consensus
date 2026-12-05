import { disagreementWeight, readDimension } from './room.js'

// The dashboard's reading of every session you're in: a ledger row per
// session with a cell per item, the open disagreements across sessions
// (worst first, with the dimension that's furthest apart), what's next
// for you to score, and which dimensions the room disagrees on most.
// Pure, so it runs under `node --test`.

// cellState is how one item reads in a session's strip, most pressing
// first: an open disagreement, then yours to score, then discussed, then
// settled.
export function cellState(item, scoredByYou) {
  const discussed = item.discussion?.status === 'discussed'
  if (item.flagged && !discussed && !item.results_hidden) return 'open'
  if (!scoredByYou) return 'todo'
  if (discussed) return 'discussed'
  return 'settled'
}

export const CELL_LABEL = {
  open: 'open disagreement',
  todo: 'yours to score',
  discussed: 'discussed',
  settled: 'settled',
}

export function dashboardView(loaded, you, { openLimit = 6, nextLimit = 5 } = {}) {
  const rows = []
  const open = []
  const next = []
  const dims = new Map()
  let toScore = 0
  let openCount = 0
  let scoredItems = 0
  let withinThreshold = 0

  for (const { session, items, scores } of loaded) {
    const byItem = {}
    for (const s of scores) (byItem[s.item_id] ||= []).push(s)
    const ordered = [...items].sort((a, b) => a.order_index - b.order_index)

    const cells = []
    let yours = 0
    let sessionOpen = 0
    let lastScoredAt = null
    for (const item of ordered) {
      const itemScores = byItem[item.id] || []
      const scoredByYou = itemScores.some((s) => s.reviewer_email === you)
      const state = cellState(item, scoredByYou)
      cells.push({ itemId: item.id, n: item.order_index + 1, question: item.question, state })
      for (const s of itemScores) {
        if (s.submitted_at && (!lastScoredAt || s.submitted_at > lastScoredAt)) lastScoredAt = s.submitted_at
      }

      if (scoredByYou) yours++
      else {
        toScore++
        next.push({ session, item })
      }
      if (state === 'open') {
        sessionOpen++
        open.push({ session, item, scores: itemScores, weight: disagreementWeight(item, itemScores, session.rubric) })
      }
      if (!item.results_hidden && itemScores.length > 1) {
        scoredItems++
        if (!item.flagged) withinThreshold++
      }
      if (item.flagged && !item.results_hidden) {
        for (const name of item.disagreeing_dimensions || []) {
          const entry = dims.get(name) || { name, open: 0, discussed: 0 }
          if (item.discussion?.status === 'discussed') entry.discussed++
          else entry.open++
          dims.set(name, entry)
        }
      }
    }
    openCount += sessionOpen
    rows.push({
      session,
      total: items.length,
      yours,
      open: sessionOpen,
      cells,
      lastScoredAt,
      needsYou: yours < items.length || sessionOpen > 0,
    })
  }

  // Sessions waiting on you first, then the rest; newest first within each.
  rows.sort(
    (a, b) =>
      Number(b.needsYou) - Number(a.needsYou) ||
      String(b.session.created_at).localeCompare(String(a.session.created_at)),
  )
  const rank = new Map(rows.map((r, i) => [r.session.id, i]))

  open.sort((a, b) => b.weight - a.weight || rank.get(a.session.id) - rank.get(b.session.id))
  next.sort((a, b) => rank.get(a.session.id) - rank.get(b.session.id) || a.item.order_index - b.item.order_index)

  return {
    summary: {
      sessions: loaded.length,
      items: loaded.reduce((n, l) => n + l.items.length, 0),
      toScore,
      toScoreSessions: rows.filter((r) => r.yours < r.total).length,
      open: openCount,
      openSessions: rows.filter((r) => r.open > 0).length,
      // Of the items at least two reviewers have scored (and you can
      // see), the share that sits within the threshold.
      withinShare: scoredItems ? withinThreshold / scoredItems : null,
    },
    rows,
    open: open.slice(0, openLimit).map((o) => ({ ...o, worst: worstDimension(o.item, o.scores, o.session.rubric) })),
    openTotal: open.length,
    next: next.slice(0, nextLimit),
    nextTotal: next.length,
    dimensions: [...dims.values()].sort((a, b) => b.open + b.discussed - (a.open + a.discussed) || b.open - a.open),
  }
}

// worstDimension is the flagged dimension furthest apart, as a share of
// its range, with its reading, for drawing one mini axis.
export function worstDimension(item, scores, rubric) {
  let best = null
  for (const dim of rubric) {
    if (!(item.disagreeing_dimensions || []).includes(dim.name)) continue
    const reading = readDimension(dim, scores, item.disagreeing_dimensions)
    if (reading.count < 2) continue
    const range = dim.type === 'pass_fail' ? 1 : Math.max(1, dim.scale_max - 1)
    const share = reading.spread / range
    if (!best || share > best.share) best = { dim, reading, share }
  }
  return best
}
