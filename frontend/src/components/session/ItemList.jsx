import { forwardRef, useEffect, useRef } from 'react'
import { FILTERS, formatNumber, matchesFilter, readDimension, shortDim, uniqueViewers } from '../../lib/room'
import { ArrivingAvatar } from '../PresenceIndicator'

/**
 * The batch down the left: filter tabs with counts, then a row per item
 * with its number, question, where it stands and a small glyph of the
 * spread on each dimension. Rows you've settled (scored, nothing open)
 * step back so what's left to do stands out.
 *
 * The rows are one Tab stop (the open item's row): the arrow keys, Home
 * and End move between them and open the item they land on, and Tab
 * leaves the list for the item itself.
 */
const ItemList = forwardRef(function ItemList(
  {
    items,
    states,
    scoresByItem,
    session,
    presence,
    presenceSettled,
    you,
    filter,
    onFilter,
    selectedId,
    onSelect,
    flashes,
  },
  ref,
) {
  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.id, items.filter((i) => matchesFilter(f.id, states[i.id])).length]),
  )
  const shown = items.filter((i) => matchesFilter(filter, states[i.id]))
  const tabStop = shown.some((i) => i.id === selectedId) ? selectedId : shown[0]?.id
  const navRef = useRef(null)

  // When the open item changes while you're in the list (arrow keys, or
  // J/K), keep focus on its row so it never sits on a row you've left.
  useEffect(() => {
    const nav = navRef.current
    if (!nav || !selectedId || !nav.contains(document.activeElement)) return
    if (!document.activeElement.classList.contains('row')) return
    const row = nav.querySelector(`[data-item="${selectedId}"]`)
    if (row && row !== document.activeElement) row.focus()
  }, [selectedId])

  function onRowKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const at = shown.findIndex((i) => i.id === e.currentTarget.dataset.item)
    let next
    if (e.key === 'ArrowDown') next = Math.min(shown.length - 1, at + 1)
    else if (e.key === 'ArrowUp') next = Math.max(0, at - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = shown.length - 1
    else return
    e.preventDefault()
    const id = shown[next].id
    if (id === selectedId) navRef.current?.querySelector(`[data-item="${id}"]`)?.focus()
    else onSelect(id)
  }

  return (
    <nav className="items" aria-label="Items" ref={navRef}>
      <div className="items__filters" role="group" aria-label="Filter items">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            className={`items__filter${filter === f.id ? ' is-on' : ''}`}
            onClick={() => onFilter(f.id)}
          >
            {f.label}
            <span className="items__filter-count">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="items__empty">{emptyText(filter)}</p>
      ) : (
        <ol className="items__list" ref={ref}>
          {shown.map((item) => {
            const state = states[item.id]
            const scores = scoresByItem[item.id] || []
            const viewers = uniqueViewers(presence, item.id, you)
            const settled = state.mine && !state.needsDiscussion
            const selected = item.id === selectedId
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-item={item.id}
                  className={`row${selected ? ' is-selected' : ''}${settled ? ' is-settled' : ''}`}
                  aria-current={selected ? 'true' : undefined}
                  tabIndex={item.id === tabStop ? 0 : -1}
                  onClick={() => onSelect(item.id)}
                  onKeyDown={onRowKey}
                >
                  {flashes[item.id] && <span key={flashes[item.id]} className="row__flash" aria-hidden="true" />}
                  <span className="row__num">{item.order_index + 1}</span>
                  <span className="row__main">
                    <span className="row__q">{item.question}</span>
                    <span className="row__meta">
                      <RowMeta item={item} state={state} scores={scores} session={session} you={you} />
                    </span>
                  </span>
                  <span className="row__side">
                    {viewers.length > 0 && (
                      <span className="row__here">
                        {viewers.slice(0, 3).map((v) => (
                          <ArrivingAvatar
                            key={v.reviewer_email}
                            settled={presenceSettled}
                            email={v.reviewer_email}
                            title={`${v.reviewer_email} is here`}
                          />
                        ))}
                      </span>
                    )}
                    <Glyph item={item} scores={scores} rubric={session.rubric} />
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </nav>
  )
})

export default ItemList

function emptyText(filter) {
  switch (filter) {
    case 'to-score':
      return 'Nothing left to score. Every item has your marks.'
    case 'needs-discussion':
      return 'No open disagreements.'
    case 'discussed':
      return 'Nothing has been marked discussed yet.'
    default:
      return 'No items.'
  }
}

function RowMeta({ item, state, scores, session, you }) {
  const tally = `${scores.length}/${session.members.length}`
  if (!state.mine) {
    return (
      <>
        {tally} scored · <span className="is-you">yours to score</span>
        {state.sealed && scores.length > 0 ? ' · sealed' : ''}
      </>
    )
  }
  if (state.discussed) {
    const by = item.discussion.discussed_by
    return (
      <>
        {tally} · discussed by {by === you ? 'you' : by.split('@')[0]}
      </>
    )
  }
  if (state.needsDiscussion) {
    const phrases = session.rubric
      .filter((dim) => (item.disagreeing_dimensions || []).includes(dim.name))
      .map((dim) => {
        const r = readDimension(dim, scores)
        return dim.type === 'pass_fail'
          ? `split ${shortDim(dim.name)}`
          : `Δ${formatNumber(r.spread ?? 0)} ${shortDim(dim.name)}`
      })
    return (
      <>
        {tally} · {state.reopened ? 'reopened · ' : ''}
        <span className="is-pencil">{phrases.join(' · ')}</span>
      </>
    )
  }
  if (scores.length < 2) return <>{tally} scored</>
  const unison = session.rubric.every((dim) => readDimension(dim, scores).spread === 0)
  return (
    <>
      {tally} · {unison ? 'unison' : 'within threshold'}
    </>
  )
}

// Glyph: one short vertical stroke per dimension, from the lowest mark to
// the highest, drawn over a faint staff. A dot is agreement.
function Glyph({ item, scores, rubric }) {
  const pitch = 34 / Math.max(1, rubric.length)
  return (
    <svg className="glyph" viewBox="0 0 40 20" aria-hidden="true">
      <path className="glyph__staff" d="M2 3H38M2 10H38M2 17H38" />
      {!item.results_hidden &&
        rubric.map((dim, i) => {
          const r = readDimension(dim, scores, item.disagreeing_dimensions || [])
          if (r.count === 0) return null
          const lo = dim.type === 'pass_fail' ? 0 : 1
          const hi = dim.type === 'pass_fail' ? 1 : dim.scale_max
          const y = (v) => 3 + (1 - (v - lo) / Math.max(1, hi - lo)) * 14
          const x = 3 + pitch * (i + 0.5)
          return (
            <line
              key={dim.name}
              className={`glyph__mark${r.over ? ' is-over' : ''}`}
              x1={x}
              x2={x}
              y1={y(r.max)}
              y2={y(r.min)}
            />
          )
        })}
    </svg>
  )
}
