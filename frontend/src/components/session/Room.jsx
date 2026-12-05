import { useLayoutEffect, useRef, useState } from 'react'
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
  const [stavesRef, width] = useWidth(380)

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
        {!sealed && <DiscussionState key={item.id} item={item} you={you} onSetDiscussion={onSetDiscussion} />}

        {sealed && hiddenCount > 0 && (
          <p className="room__sealed">
            {hiddenCount === 1 ? 'One reviewer has' : `${hiddenCount} reviewers have`} scored this item. Their marks
            appear here when you submit yours.
          </p>
        )}

        <div className="room__staves" ref={stavesRef}>
          {session.rubric.map((dim, i) => (
            <Staff
              key={dim.name}
              dim={dim}
              reading={readings[i]}
              columns={columns}
              you={you}
              draft={draft[dim.name]}
              threshold={session.disagreement_threshold}
              itemKey={item.id}
              width={width}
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

function DiscussionState({ item, you, onSetDiscussion }) {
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
      <div className="stamp" key={`${item.id}:discussed`}>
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
      </div>
    )
  }

  return (
    <div className="flag">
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
    </div>
  )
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
function useWidth(initial) {
  const ref = useRef(null)
  const [width, setWidth] = useState(initial)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}
