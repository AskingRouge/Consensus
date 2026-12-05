import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellState, dashboardView, worstDimension } from './dashboard.js'

const scope = { name: 'Scope', type: 'scale', scale_max: 5 }
const safety = { name: 'Safety', type: 'pass_fail' }
const rubric = [scope, safety]

const sc = (item, who, a, b, at = '2026-12-01T10:00:00Z') => ({
  item_id: item,
  reviewer_email: who,
  rubric_scores: { Scope: a, Safety: b },
  submitted_at: at,
})

function fixture() {
  const busy = {
    session: { id: 's1', name: 'Busy', created_at: '2026-12-01T00:00:00Z', rubric, members: ['me', 'bo'] },
    items: [
      { id: 'a', order_index: 0, question: 'A?', flagged: true, disagreeing_dimensions: ['Scope'] },
      { id: 'b', order_index: 1, question: 'B?' },
      {
        id: 'c',
        order_index: 2,
        question: 'C?',
        flagged: true,
        disagreeing_dimensions: ['Safety'],
        discussion: { status: 'discussed' },
      },
    ],
    scores: [
      sc('a', 'me', 1, 1),
      sc('a', 'bo', 4, 1, '2026-12-02T09:00:00Z'),
      sc('b', 'bo', 3, 1),
      sc('c', 'me', 3, 1),
      sc('c', 'bo', 3, 0),
    ],
  }
  const done = {
    session: { id: 's2', name: 'Done', created_at: '2026-12-03T00:00:00Z', rubric, members: ['me'] },
    items: [{ id: 'd', order_index: 0, question: 'D?' }],
    scores: [sc('d', 'me', 5, 1), sc('d', 'bo', 5, 1)],
  }
  return [done, busy]
}

test('cellState: open beats yours-to-score beats discussed', () => {
  assert.equal(cellState({ flagged: true }, false), 'open')
  assert.equal(cellState({ flagged: true, results_hidden: true }, false), 'todo')
  assert.equal(cellState({ flagged: true, discussion: { status: 'discussed' } }, true), 'discussed')
  assert.equal(cellState({}, true), 'settled')
  assert.equal(cellState({ flagged: true, discussion: { status: 'reopened' } }, true), 'open')
})

test('dashboardView: ledger, summary, open, next, dimensions', () => {
  const view = dashboardView(fixture(), 'me')
  assert.deepEqual(
    view.rows.map((r) => r.session.name),
    ['Busy', 'Done'],
    'sessions waiting on you come first even when older',
  )
  const busy = view.rows[0]
  assert.deepEqual(
    busy.cells.map((c) => c.state),
    ['open', 'todo', 'discussed'],
  )
  assert.equal(busy.yours, 2)
  assert.equal(busy.open, 1)
  assert.equal(busy.lastScoredAt, '2026-12-02T09:00:00Z')

  assert.equal(view.summary.toScore, 1)
  assert.equal(view.summary.toScoreSessions, 1)
  assert.equal(view.summary.open, 1)
  assert.equal(view.summary.items, 4)
  // a, c, d have two reviewers; a and c are flagged.
  assert.equal(view.summary.withinShare, 1 / 3)

  assert.equal(view.open.length, 1)
  assert.equal(view.open[0].item.id, 'a')
  assert.equal(view.open[0].worst.dim.name, 'Scope')
  assert.equal(view.open[0].worst.reading.spread, 3)

  assert.deepEqual(
    view.next.map((n) => n.item.id),
    ['b'],
  )
  assert.deepEqual(view.dimensions, [
    { name: 'Scope', open: 1, discussed: 0 },
    { name: 'Safety', open: 0, discussed: 1 },
  ])
})

test('dashboardView with nothing', () => {
  const view = dashboardView([], 'me')
  assert.equal(view.summary.withinShare, null)
  assert.equal(view.rows.length, 0)
})

test('worstDimension prefers the widest share of range', () => {
  const item = { disagreeing_dimensions: ['Scope', 'Safety'] }
  const w = worstDimension(item, [sc('x', 'me', 2, 1), sc('x', 'bo', 4, 0)], rubric)
  assert.equal(w.dim.name, 'Safety', 'a pass/fail split is the full range; Δ2 on 1-5 is half')
})
