import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion, useArrived, useSettled } from '../../hooks/useArrival'
import { formatNumber, orderMarks, readDimension } from '../../lib/room'
import ScoreDock from './ScoreDock'
import Staff from './Staff'

/**
 * "The room": where everyone landed on the open item, one staff per
 * dimension, with the disagreement flag (and its Discussed state) above
 * and your score pinned below.
 */
export default function Room({
  item,
  session,
  scores,
  you,
  draft,
  activeDim,
  onActivate,
  onSet,
  onSubmit,
  submitting,
  scoreError,
  onSetDiscussion,
  after,
}) {
  const mine = scores.find((s) => s.reviewer_email === you) || null
  const sealed = Boolean(item.results_hidden)
  const hiddenCount = scores.filter((s) => s.hidden).length
  const readings = session.rubric.map((dim) => readDimension(dim, scores, item.disagreeing_dimensions || []))

  // Same reviewer order on every staff: you first, then whoever has a
  // visible mark on this item.
  const visible = new Set(readings.flatMap((r) => r.marks.map((m) => m.email)))
  visible.add(you)
  const columns = orderMarks(
    [...visible].map((email) => ({ email })),
    you,
  ).map((m) => m.email)

  const complete = session.rubric.every((dim) => draft[dim.name] !== undefined)
  const members = session.members.length
  const [stavesRef, width, resizing] = useWidth(380)

  // Opening an item draws it as it stands; only what changes after that
  // moves. A blind item unsealing while it's open is the reveal: the
  // room's marks land in column order and brackets draw after the last.
  const settled = useSettled(item.id)
  const revealing = useReveal(item.id, sealed)
  const reveal = revealing ? (i) => revealDelay(i, columns.length) : null

  // The flag, stamp or sealed note above the staves can change height
  // while the item is open; the staves slide to their new place instead
  // of jumping.
  const slot = sealed ? `sealed:${hiddenCount > 0}` : `${item.flagged}:${item.discussion?.status || ''}`
  useSlide(stavesRef, item.id, slot)

  return (
    <section
      className={`room${item.discussion?.status === 'discussed' ? ' is-discussed' : ''}`}
      aria-labelledby="room-title"
    >
      <header className="room__head">
        <h2 id="room-title">The room</h2>
        <span className="room__count">
          {scores.length} of {members} scored · threshold Δ{formatNumber(session.disagreement_threshold)}
        </span>
      </header>

      <div className="room__body">
        {!sealed && (
          <DiscussionState key={item.id} item={item} you={you} settled={settled} onSetDiscussion={onSetDiscussion} />
        )}

        {sealed && hiddenCount > 0 && (
          <p className="room__sealed">
            {hiddenCount === 1 ? 'One reviewer has' : `${hiddenCount} reviewers have`} scored this item. Their marks
            appear here when you submit yours.
          </p>
        )}

        <div className={`room__staves${resizing ? ' is-resizing' : ''}`} ref={stavesRef}>
          {session.rubric.map((dim, i) => (
            <Staff
              key={`${item.id}:${dim.name}`}
              dim={dim}
              reading={readings[i]}
              columns={columns}
              you={you}
              draft={draft[dim.name]}
              threshold={session.disagreement_threshold}
              width={width}
              settled={settled}
              reveal={reveal}
            />
          ))}
        </div>
      </div>

      <ScoreDock
        rubric={session.rubric}
        draft={draft}
        activeDim={activeDim}
        onActivate={onActivate}
        onSet={onSet}
        onSubmit={onSubmit}
        submitting={submitting}
        error={scoreError}
        mine={mine}
        complete={complete}
        after={after}
      />
    </section>
  )
}

function DiscussionState({ item, you, settled, onSetDiscussion }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const d = item.discussion
  const discussed = d?.status === 'discussed'

  if (!item.flagged && !discussed) return null

  async function run(next) {
    setBusy(true)
    setError(null)
    try {
      await onSetDiscussion(item.id, next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const who = (email) => (email === you ? 'you' : email.split('@')[0])

  if (discussed) {
    return (
      <Arrive key="stamp" className="stamp" settled={settled}>
        <div className="stamp__mark">
          <strong>Discussed</strong>
          <span>
            by {who(d.discussed_by)} · {formatWhen(d.discussed_at)}
          </span>
        </div>
        <button type="button" className="btn btn--text" disabled={busy} onClick={() => run(false)}>
          Reopen
        </button>
        {error && <p className="error-text small">{error}</p>}
      </Arrive>
    )
  }

  return (
    <Arrive key="flag" className="flag" settled={settled}>
      <div className="flag__text">
        <strong>Needs discussion</strong>
        <span>{(item.disagreeing_dimensions || []).join(', ')}</span>
        {d?.status === 'reopened' && (
          <span className="flag__reopened">
            Reopened by {who(d.reopened_by)}
            {d.reopen_reason === 'new_disagreement' ? ' with a new disagreement' : ''}
            {d.reopened_at ? ` · ${formatWhen(d.reopened_at)}` : ''}
          </span>
        )}
      </div>
      <button type="button" className="btn flag__action" disabled={busy} onClick={() => run(true)}>
        Mark discussed
      </button>
      {error && <p className="error-text small">{error}</p>}
    </Arrive>
  )
}

// A block that gets `is-arriving` if it mounted while the item was open.
function Arrive({ className, settled, children }) {
  const arrived = useArrived(settled)
  return <div className={`${className}${arrived ? ' is-arriving' : ''}`}>{children}</div>
}

// Reveal timing: your mark lands first (it comes back with your submit),
// the room's follow from 90ms, 45ms apart (closer together in a big room,
// so they're all down within about a third of a second), and the bracket
// starts drawing as the last mark settles. Column 0 is you.
const REVEAL_AFTER_YOU = 90
const REVEAL_STEP = 45
const REVEAL_SPAN = 240
const REVEAL_MS = 1500

function revealDelay(i, count) {
  const step = Math.min(REVEAL_STEP, REVEAL_SPAN / Math.max(1, count - 2))
  const last = REVEAL_AFTER_YOU + Math.max(0, count - 2) * step
  if (i >= count) return Math.round(last + 200)
  return Math.round(REVEAL_AFTER_YOU + Math.max(0, i - 1) * step)
}

// useReveal is true for a moment after the open item stops being sealed.
function useReveal(itemId, sealed) {
  const [seen, setSeen] = useState({ itemId, sealed, revealing: false })
  if (seen.itemId !== itemId || seen.sealed !== sealed) {
    setSeen({ itemId, sealed, revealing: seen.itemId === itemId && seen.sealed && !sealed })
  }
  useEffect(() => {
    if (!seen.revealing) return undefined
    const timer = setTimeout(() => setSeen((s) => ({ ...s, revealing: false })), REVEAL_MS)
    return () => clearTimeout(timer)
  }, [seen.revealing])
  return seen.revealing
}

// useSlide animates an element from where it was to where it is now
// (a FLIP) when `key` changes within the same `scope`, so content that
// appears or disappears above it doesn't make it jump. It records the
// element's place after every render, so the starting point is never stale.
function useSlide(ref, scope, key) {
  const last = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // offsetTop is the element's place in the layout, ignoring transforms,
    // so a render in the middle of a slide records where the element sits,
    // not wherever the slide has carried it so far.
    const top = el.offsetTop
    const prev = last.current
    last.current = { scope, key, top }
    if (!prev || prev.scope !== scope || prev.key === key || prefersReducedMotion()) return
    // Start from where it is on screen now: a slide that interrupts another
    // carries on from it instead of jumping back to a resting place.
    const shown = getComputedStyle(el).transform
    const inFlight = shown && shown !== 'none' ? new DOMMatrixReadOnly(shown).m42 : 0
    for (const animation of el.getAnimations()) animation.cancel()
    const delta = prev.top + inFlight - top
    if (Math.abs(delta) < 1) return
    el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], {
      duration: 260,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    })
  })
}

function formatWhen(iso) {
  const date = new Date(iso)
  const sameDay = date.toDateString() === new Date().toDateString()
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

// useWidth tracks an element's width, so the staves draw at 1:1 and their
// labels keep their size however wide the panel is.
// While the width is changing (the rail folding, the window resizing),
// `resizing` is true so marks follow the staff at once instead of easing
// behind it. It starts out true as well: the first render draws at the
// `initial` guess, and the move to the measured width is part of opening
// the room, not something that happened in it.
function useWidth(initial) {
  const ref = useRef(null)
  const [width, setWidth] = useState(initial)
  const [resizing, setResizing] = useState(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    let current = null
    let timer
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width)
      if (w <= 0 || w === current) return
      if (current !== null) {
        setResizing(true)
        clearTimeout(timer)
        timer = setTimeout(() => setResizing(false), 200)
      }
      current = w
      setWidth(w)
    }
    measure()
    // Settled at the measured width: from the next frame, changes animate.
    const frame = requestAnimationFrame(() => setResizing(false))
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])
  return [ref, width, resizing]
}
