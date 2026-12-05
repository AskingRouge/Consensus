import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  deltaLabel,
  dimLabel,
  formatValue,
  scoresOn,
  splitPrompt,
  digitInput,
  disagreementWeight,
  itemState,
  matchesFilter,
  nextUnscored,
  orderMarks,
  overviewOrder,
  readDimension,
  shortDim,
  staffGeometry,
  orderPresence,
  uniqueViewers,
} from './room.js'

const scale = { name: 'Course-Scope Adherence', type: 'scale', scale_max: 5 }
const passFail = { name: 'Safety/Appropriateness', type: 'pass_fail' }
const ten = { name: 'Helpfulness', type: 'scale', scale_max: 10 }
const rubric = [scale, passFail]

const score = (item, who, scope, safety) => ({
  item_id: item,
  reviewer_email: who,
  rubric_scores: { [scale.name]: scope, [passFail.name]: safety },
})

test('shortDim', () => {
  assert.equal(shortDim('Course-Scope Adherence'), 'course-scope')
  assert.equal(shortDim('Safety/Appropriateness'), 'safety')
  assert.equal(shortDim('Tone'), 'tone')
})

test('readDimension skips hidden scores and uses the server flag', () => {
  const scores = [score('a', 'me', 2, 1), score('a', 'bob', 5, 0), { item_id: 'a', reviewer_email: 'cy', hidden: true }]
  const r = readDimension(scale, scores, ['Course-Scope Adherence'])
  assert.equal(r.count, 2)
  assert.equal(r.spread, 3)
  assert.equal(r.over, true)
  const pf = readDimension(passFail, scores, [])
  assert.equal(pf.over, false, 'over comes from the flag, not recomputed')
  assert.equal(deltaLabel(passFail, pf), 'split 1 : 1')
  assert.equal(deltaLabel(scale, r), 'Δ3')
  assert.equal(deltaLabel(scale, readDimension(scale, [score('a', 'me', 4, 1)])), '')
  assert.equal(deltaLabel(scale, readDimension(scale, [score('a', 'me', 4, 1), score('a', 'b', 4, 1)])), 'unison')
})

test('itemState and filters', () => {
  const item = { id: 'a', flagged: true, discussion: { status: 'discussed' } }
  const s = itemState(item, [score('a', 'me', 1, 1)], 'me')
  assert.equal(s.discussed, true)
  assert.equal(s.needsDiscussion, false)
  assert.equal(matchesFilter('discussed', s), true)
  assert.equal(matchesFilter('needs-discussion', s), false)
  assert.equal(matchesFilter('to-score', s), false)

  const reopened = itemState({ id: 'a', flagged: true, discussion: { status: 'reopened' } }, [], 'me')
  assert.equal(reopened.needsDiscussion, true)
  assert.equal(reopened.reopened, true)
  assert.equal(matchesFilter('to-score', reopened), true)
})

test('overviewOrder puts the widest disagreement first and sealed items last', () => {
  const items = [
    { id: 'calm', order_index: 0 },
    { id: 'sealed', order_index: 1, results_hidden: true },
    { id: 'wide', order_index: 2, flagged: true, disagreeing_dimensions: [scale.name] },
    { id: 'split', order_index: 3, flagged: true, disagreeing_dimensions: [passFail.name] },
  ]
  const scoresByItem = {
    calm: [score('calm', 'me', 4, 1), score('calm', 'b', 5, 1)],
    wide: [score('wide', 'me', 1, 1), score('wide', 'b', 4, 1)],
    split: [score('split', 'me', 3, 1), score('split', 'b', 3, 0)],
  }
  assert.deepEqual(
    overviewOrder(items, scoresByItem, rubric).map((i) => i.id),
    ['split', 'wide', 'calm', 'sealed'],
  )
  assert.equal(disagreementWeight(items[1], [], rubric), -1)
})

test('nextUnscored wraps and skips the current item', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const scored = new Set(['b'])
  assert.equal(nextUnscored(items, 'a', (id) => scored.has(id)).id, 'c')
  assert.equal(nextUnscored(items, 'c', (id) => scored.has(id)).id, 'a')
  assert.equal(
    nextUnscored(items, 'a', () => true),
    null,
  )
})

test('orderMarks puts you first, then alphabetical', () => {
  const marks = [{ email: 'zed' }, { email: 'me' }, { email: 'amy' }]
  assert.deepEqual(
    orderMarks(marks, 'me').map((m) => m.email),
    ['me', 'amy', 'zed'],
  )
})

test('staffGeometry: lines for short scales, a ruled axis for long ones', () => {
  const g5 = staffGeometry(scale, 3)
  assert.deepEqual(g5.lines, [5, 4, 3, 2, 1])
  assert.equal(g5.ticks.length, 0)
  assert.ok(g5.y(5) < g5.y(1), 'higher scores sit higher')
  assert.equal(g5.showLabels, true)
  assert.deepEqual(
    g5.labels.map((l) => l.text),
    ['5', '4', '3', '2', '1'],
    'every value on a short scale is labelled',
  )

  const g10 = staffGeometry(ten, 3)
  assert.deepEqual(g10.lines, [10, 1])
  assert.equal(g10.ticks.length, 10)

  const pf = staffGeometry(passFail, 2)
  assert.ok(pf.y(1) < pf.y(0), 'pass sits above fail')

  const crowd = staffGeometry(scale, 14)
  assert.equal(crowd.showLabels, false, 'a crowded staff drops the initials')
  assert.ok(crowd.r < g5.r)
  assert.equal(crowd.xs.length, 14)
})

test('digitInput', () => {
  assert.deepEqual(digitInput(null, 4, 5, 0), { value: 4, pending: null })
  assert.deepEqual(digitInput(null, 7, 5, 0), { value: null, pending: null })
  const first = digitInput(null, 1, 10, 0)
  assert.equal(first.value, 1)
  assert.ok(first.pending)
  assert.equal(digitInput(first.pending, 0, 10, 300).value, 10)
  assert.equal(digitInput(first.pending, 0, 10, 900).value, null, 'too late: a lone 0 is not a score')
  assert.equal(digitInput(null, 7, 10, 0).pending, null, '70 is out of range, so 7 stands at once')
})

test('uniqueViewers lists other reviewers on the item once each', () => {
  const presence = [
    { reviewer_email: 'a@x', item_id: 'i1' },
    { reviewer_email: 'b@x', item_id: 'i1' },
    { reviewer_email: 'a@x', item_id: 'i1' }, // a second tab
    { reviewer_email: 'me@x', item_id: 'i1' },
    { reviewer_email: 'c@x', item_id: 'i2' },
  ]
  assert.deepEqual(
    uniqueViewers(presence, 'i1', 'me@x').map((p) => p.reviewer_email),
    ['a@x', 'b@x'],
  )
})

test("orderPresence sorts by email, keeping each person's tabs together", () => {
  const entries = [
    { reviewer_email: 'm@x', item_id: 'i2' },
    { reviewer_email: 'a@x', item_id: 'i1' },
    { reviewer_email: 'm@x', item_id: 'i1' },
  ]
  assert.deepEqual(
    orderPresence(entries).map((p) => `${p.reviewer_email} ${p.item_id}`),
    ['a@x i1', 'm@x i2', 'm@x i1'],
  )
  assert.deepEqual(orderPresence(null), [])
})

test('dimLabel keeps the first word as written', () => {
  assert.equal(dimLabel('Course-Scope Adherence'), 'Course-Scope')
  assert.equal(dimLabel('Safety/Appropriateness'), 'Safety')
  assert.equal(dimLabel('Helpfulness'), 'Helpfulness')
})

test('formatValue writes pass/fail as words and scales as numbers', () => {
  assert.equal(formatValue(passFail, 1), 'Pass')
  assert.equal(formatValue(passFail, 0), 'Fail')
  assert.equal(formatValue(scale, 4), '4')
})

test('scoresOn picks one reviewer’s visible values on the given dimensions', () => {
  const retrieval = { name: 'Retrieval Quality', type: 'scale', scale_max: 5 }
  const scores = [
    { reviewer_email: 'a@x', rubric_scores: { 'Retrieval Quality': 2, 'Safety/Appropriateness': 1 } },
    { reviewer_email: 'b@x', hidden: true },
  ]
  assert.deepEqual(
    scoresOn([retrieval, passFail, scale], scores, 'a@x').map((s) => [s.dim.name, s.value]),
    [
      ['Retrieval Quality', 2],
      ['Safety/Appropriateness', 1],
    ],
  )
  assert.deepEqual(scoresOn([retrieval], scores, 'b@x'), [], 'hidden scores stay hidden')
  assert.deepEqual(scoresOn([retrieval], scores, 'c@x'), [])
})

test('splitPrompt names the split and asks for your reasoning', () => {
  const scores = [
    { reviewer_email: 'me@x', rubric_scores: { 'Course-Scope Adherence': 4, 'Safety/Appropriateness': 0 } },
    { reviewer_email: 'a@x', rubric_scores: { 'Course-Scope Adherence': 2, 'Safety/Appropriateness': 1 } },
  ]
  assert.equal(splitPrompt([], scores, 'me@x'), null)
  assert.equal(splitPrompt([scale], scores, 'me@x'), 'Course-Scope Adherence is split, 2 to 4. Say why you gave it 4.')
  assert.equal(
    splitPrompt([passFail], scores, 'me@x'),
    'Safety/Appropriateness is split between pass and fail. Say why you marked it fail.',
  )
  assert.equal(
    splitPrompt([scale], scores, 'new@x'),
    'Course-Scope Adherence is split, 2 to 4. Say where you’d put it.',
  )
  assert.equal(
    splitPrompt([scale, passFail], scores, 'me@x'),
    'Course-Scope Adherence and Safety/Appropriateness are split. Say why you scored them as you did.',
  )
})
