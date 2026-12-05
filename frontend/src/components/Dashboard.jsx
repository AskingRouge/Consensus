import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as api from '../api'
import { useSlowLoad } from '../hooks/useSlowLoad'
import { CELL_LABEL, dashboardView } from '../lib/dashboard'
import { shortDim } from '../lib/room'
import { defaultSessionOptions, optionsError, toRequest } from '../lib/sessionOptions'
import { listSessions, loadSessionData } from '../lib/stats'
import PageBar from './PageBar'
import { Avatar } from './PresenceIndicator'
import SessionOptions from './SessionOptions'
import MiniAxis from './session/MiniAxis'

/**
 * Your desk: one sentence on what's waiting for you, a ledger of every
 * session (a cell per item, so where the room disagrees shows at a
 * glance), and beside it the open disagreements worst first, what's next
 * to score, and which dimensions the room splits on. Everything is
 * derived from the sessions themselves; nothing is stored for it.
 */
export default function Dashboard({ you }) {
  const [view, setView] = useState(null)
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(false)
  const load = useSlowLoad(!view && !error)

  useEffect(() => {
    let cancelled = false
    listSessions()
      .then(loadSessionData)
      .then(
        (loaded) => {
          if (cancelled) return
          const v = dashboardView(loaded, you)
          setView(v)
          if (v.rows.length === 0) setCreating(true)
        },
        (err) => {
          if (!cancelled) setError(err.message)
        },
      )
    return () => {
      cancelled = true
    }
  }, [you])

  return (
    <>
      <PageBar title="Dashboard">
        {!creating && (
          <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>
            New session
          </button>
        )}
      </PageBar>

      <div className={`desk${load.reveal ? ' is-revealing' : ''}`}>
        <div className="desk__main">
          {creating && <CreateSession onCancel={view?.rows.length ? () => setCreating(false) : null} />}
          {error && <p className="error-text">{error}</p>}
          {!view && !error ? <DeskSkeleton quiet={!load.placeholder} /> : view && <Ledger view={view} />}
          {view && <ByDimension dimensions={view.dimensions} />}
        </div>

        {view && view.rows.length > 0 && (
          <aside className="desk__side" aria-label="Across your sessions">
            <OpenDisagreements view={view} you={you} />
            <NextToScore view={view} />
          </aside>
        )}
      </div>
    </>
  )
}

function Ledger({ view }) {
  const { summary, rows } = view
  return (
    <>
      <div className="desk__summary">
        <p className="desk__sub">
          {summary.sessions === 0
            ? 'No sessions yet. Name your first batch to get started.'
            : `${plural(summary.items, 'item')} across ${plural(summary.sessions, 'session')}` +
              (summary.withinShare !== null
                ? ` · ${Math.round(summary.withinShare * 100)}% of items with two or more scores sit within the threshold`
                : '')}
        </p>
      </div>

      {rows.length > 0 && (
        <section className="ledger" aria-labelledby="ledger-title">
          <div className="ledger__head">
            <h2 id="ledger-title">Sessions</h2>
            <ul className="ledger__key" aria-label="Key">
              {['open', 'todo', 'discussed', 'settled'].map((s) => (
                <li key={s}>
                  <span className={`cell-mark cell-mark--${s}`} aria-hidden="true" />
                  {CELL_LABEL[s]}
                </li>
              ))}
            </ul>
          </div>
          <ol className="ledger__rows">
            {rows.map((row) => (
              <LedgerRow key={row.session.id} row={row} />
            ))}
          </ol>
        </section>
      )}
    </>
  )
}

function LedgerRow({ row }) {
  const { session, total, yours, open, cells, lastScoredAt } = row
  const left = total - yours
  const counts = cells.reduce((m, c) => ({ ...m, [c.state]: (m[c.state] || 0) + 1 }), {})
  const stripLabel = total
    ? Object.entries(counts)
        .map(([state, n]) => (state === 'open' ? plural(n, 'open disagreement') : `${n} ${CELL_LABEL[state]}`))
        .join(', ')
    : 'no items'
  return (
    <li className={`ledger__row${row.needsYou ? '' : ' is-settled'}`}>
      <div className="ledger__name">
        <span className="ledger__title">
          <Link to={`/sessions/${session.id}`} className="ledger__link">
            {session.name}
          </Link>
          {session.blind && <span className="pill pill--blind">Blind</span>}
        </span>
        <span className="ledger__meta">
          {session.created_by.split('@')[0]} · {formatDate(session.created_at)}
          {lastScoredAt && ` · scored ${formatAgo(lastScoredAt)}`}
        </span>
      </div>
      <div className="ledger__strip" role="img" aria-label={stripLabel}>
        {total === 0 ? (
          <span className="ledger__empty">No items yet</span>
        ) : (
          cells.map((c) => (
            <span key={c.itemId} className={`cell-mark cell-mark--${c.state}`} title={`${c.n}. ${c.question}`} />
          ))
        )}
      </div>
      <div className="ledger__who" aria-label={`${session.members.length} members`}>
        {session.members.slice(0, 4).map((m) => (
          <Avatar key={m} email={m} />
        ))}
        {session.members.length > 4 && <span className="ledger__more">+{session.members.length - 4}</span>}
      </div>
      <div className="ledger__yours">
        {total === 0 ? (
          <span className="muted">—</span>
        ) : left === 0 ? (
          <span>All scored</span>
        ) : (
          <>
            <span>
              <strong className="is-you">{left}</strong> to score
            </span>
            <span className="ledger__track" aria-hidden="true">
              <span style={{ transform: `scaleX(${yours / total})` }} />
            </span>
          </>
        )}
      </div>
      <div className="ledger__open">
        {open > 0 ? <span className="is-pencil">{open} open</span> : <span className="muted">—</span>}
      </div>
    </li>
  )
}

function OpenDisagreements({ view, you }) {
  return (
    <section className="side" aria-labelledby="side-open">
      <h2 id="side-open">
        Open disagreements <span className="side__count">{view.openTotal}</span>
      </h2>
      {view.open.length === 0 ? (
        <p className="side__empty">None open. Anything the room splits on shows up here, worst first.</p>
      ) : (
        <ol className="side__list">
          {view.open.map(({ session, item, worst }) => (
            <li key={item.id}>
              <Link className="side__row" to={`/sessions/${session.id}?item=${item.id}`}>
                <span className="side__q">{item.question}</span>
                <span className="side__meta">
                  {session.name}
                  {item.discussion?.status === 'reopened' && ' · reopened'}
                </span>
                {worst && (
                  <span className="side__axis">
                    <span className="side__dim">{shortDim(worst.dim.name)}</span>
                    <MiniAxis dim={worst.dim} reading={worst.reading} you={you} />
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ol>
      )}
      {view.openTotal > view.open.length && (
        <p className="side__more">and {view.openTotal - view.open.length} more in the sessions to the left</p>
      )}
    </section>
  )
}

function NextToScore({ view }) {
  if (view.nextTotal === 0) return null
  return (
    <section className="side" aria-labelledby="side-next">
      <h2 id="side-next">
        Next to score <span className="side__count">{view.nextTotal}</span>
      </h2>
      <ol className="side__list">
        {view.next.map(({ session, item }) => (
          <li key={item.id}>
            <Link className="side__row side__row--next" to={`/sessions/${session.id}?item=${item.id}`}>
              <span className="row__num">{item.order_index + 1}</span>
              <span>
                <span className="side__q">{item.question}</span>
                <span className="side__meta">{session.name}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ByDimension({ dimensions }) {
  if (dimensions.length === 0) return null
  return (
    <section className="splits" aria-labelledby="splits-title">
      <h2 id="splits-title">Where the room splits</h2>
      <p className="splits__note">Flagged items by dimension, across every session you&rsquo;re in.</p>
      <ul className="dims">
        {dimensions.map((d) => (
          <li key={d.name}>
            <span className="dims__name">{d.name}</span>
            <span className="dims__ticks" aria-hidden="true">
              {Array.from({ length: d.open }, (_, i) => (
                <span key={`o${i}`} className="cell-mark cell-mark--open" />
              ))}
              {Array.from({ length: d.discussed }, (_, i) => (
                <span key={`d${i}`} className="cell-mark cell-mark--discussed" />
              ))}
            </span>
            <span className="dims__count">
              {d.open > 0 && <span className="is-pencil">{d.open} open</span>}
              {d.open > 0 && d.discussed > 0 && ' · '}
              {d.discussed > 0 && `${d.discussed} discussed`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CreateSession({ onCancel }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [options, setOptions] = useState(defaultSessionOptions)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const nameRef = useRef(null)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) return
    const problem = optionsError(options)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const session = await api.createSession(name.trim(), toRequest(options))
      navigate(`/sessions/${session.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="create" onSubmit={submit} aria-labelledby="create-title">
      <h2 id="create-title">New session</h2>
      <div className="create__row">
        <label className="visually-hidden" htmlFor="create-name">
          Session name
        </label>
        <input
          ref={nameRef}
          id="create-name"
          type="text"
          placeholder="e.g. Week 3 Course-Scope Eval"
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="btn btn--primary" disabled={busy || !name.trim()}>
          {busy ? 'Creating…' : 'Create'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--text" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
      <details className="create__options">
        <summary>
          Rubric, threshold and blind scoring
          {options.blind && <span className="pill pill--blind">Blind</span>}
        </summary>
        <SessionOptions value={options} onChange={setOptions} disabled={busy} />
      </details>
      {error && <p className="error-text small">{error}</p>}
    </form>
  )
}

function DeskSkeleton({ quiet }) {
  return (
    <div aria-busy="true" className={quiet ? 'is-quiet' : undefined}>
      <div className="skeleton" style={{ height: 28, width: '60%', marginBottom: 12 }} />
      <div className="skeleton" style={{ height: 14, width: '40%', marginBottom: 40 }} />
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="skeleton skeleton-row" />
      ))}
    </div>
  )
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function formatDate(iso) {
  const d = new Date(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

function formatAgo(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return formatDate(iso)
}
