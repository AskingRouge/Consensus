import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import useMediaQuery from '../hooks/useMediaQuery'
import { computeStats, listSessions } from '../lib/stats'
import Logo from './Logo'
import { FinalBarline } from './PageBar'
import { Avatar } from './PresenceIndicator'

// How long the rail's labels take to fade in as it opens: the width
// transition (--dur, 220ms) plus the labels' 60ms head start for the edge.
const RAIL_OPEN_MS = 300

// 'collapsed' or 'expanded', set only when you click the toggle.
const COLLAPSE_KEY = 'consensus:rail'
// Pages dispatch this on window after a change that moves the rail's
// numbers (a score, a discussion mark, new items).
export const CHANGED_EVENT = 'consensus:changed'
const NARROW = '(max-width: 760px)'
const MEDIUM = '(max-width: 1180px)'
const QUEUE_LIMIT = 6

/**
 * The indigo rail: brand, your sessions (every one you're in, with how
 * far you are through it, those with items left for you first), the sessions with open disagreements, and you.
 * Numbers come from the same computeStats the dashboard uses, so the two
 * can't disagree, and reload on every navigation.
 */
export default function Sidebar({ you, onLogout }) {
  const location = useLocation()

  const [preference, setPreference] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY)
    } catch {
      return null
    }
  })
  const [sessions, setSessions] = useState(null)
  const [stats, setStats] = useState(null)
  const [changes, setChanges] = useState(0)
  // True for a moment after you open the rail, so its labels fade in behind
  // the widening edge; at any other time (a page load, moving between
  // pages) they are simply there.
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    const bump = () => setChanges((n) => n + 1)
    window.addEventListener(CHANGED_EVENT, bump)
    return () => window.removeEventListener(CHANGED_EVENT, bump)
  }, [])

  // On a phone the rail always folds to its icons. Up to 1180px it folds
  // by default, so the session view keeps room for the item list, unless
  // you've opened it yourself; on wider screens it's open unless you
  // folded it.
  const narrow = useMediaQuery(NARROW)
  const medium = useMediaQuery(MEDIUM)
  const collapsed = narrow || (preference ? preference === 'collapsed' : medium)

  function toggle() {
    const next = collapsed ? 'expanded' : 'collapsed'
    setOpening(next === 'expanded')
    setPreference(next)
    try {
      localStorage.setItem(COLLAPSE_KEY, next)
    } catch {
      // private browsing / storage disabled: the choice just won't persist
    }
  }

  useEffect(() => {
    if (!opening) return undefined
    const timer = setTimeout(() => setOpening(false), RAIL_OPEN_MS)
    return () => clearTimeout(timer)
  }, [opening])

  // Reload on every navigation and after every change a page announces;
  // it's how a session you were just invited to (or just scored something
  // in) shows up here without a reload. The session list is always
  // fetched; each session's items and scores come from the short-lived
  // copy in lib/stats unless that session changed.
  useEffect(() => {
    let cancelled = false
    listSessions().then(
      (list) => {
        if (cancelled) return
        setSessions(list)
        computeStats(list, you).then(
          (s) => {
            if (!cancelled) setStats(s)
          },
          () => {},
        )
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [location.pathname, you, changes])

  const rows = queueRows(sessions, stats)
  const open = stats ? stats.perSession.filter((s) => s.open > 0) : []
  const toScore = stats ? stats.totalPending : 0
  const openTotal = open.reduce((n, s) => n + s.open, 0)
  const onDashboard = location.pathname === '/'

  return (
    <aside className={`rail${collapsed ? ' is-collapsed' : opening ? ' is-opening' : ''}`} aria-label="Sessions">
      <div className="rail__top">
        <Link to="/" className="rail__brand" aria-label="Consensus, dashboard">
          <Logo size={26} wordmark={!collapsed} />
        </Link>
        {!narrow && (
          <button
            type="button"
            className="rail__collapse"
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg className="rail__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 6l-6 6 6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
      </div>

      <div className="rail__body">
        <nav aria-label="Main">
          <Link
            to="/"
            className={`rail__link${onDashboard ? ' is-active' : ''}`}
            aria-current={onDashboard ? 'page' : undefined}
            title={collapsed ? 'Dashboard' : undefined}
          >
            <span className="rail__icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="9" cy="12" r="2.2" fill="currentColor" />
                <circle cx="15" cy="6" r="2.2" fill="currentColor" />
              </svg>
              {collapsed && toScore > 0 && (
                <span className="rail__badge rail__badge--you" aria-label={`${toScore} to score`}>
                  {toScore}
                </span>
              )}
              {collapsed && openTotal > 0 && (
                <span className="rail__badge rail__badge--pencil" aria-label={`${openTotal} open disagreements`}>
                  {openTotal}
                </span>
              )}
            </span>
            {!collapsed && <span>Dashboard</span>}
          </Link>
        </nav>

        {!collapsed && rows && (
          <section className="rail__section" aria-labelledby="rail-queue">
            <h2 id="rail-queue">Sessions</h2>
            {rows.length === 0 ? (
              <p className="rail__empty">No sessions yet. Create one from the dashboard.</p>
            ) : (
              <>
                {rows.slice(0, QUEUE_LIMIT).map((row) => (
                  <SessionLink key={row.id} row={row} active={location.pathname === `/sessions/${row.id}`}>
                    <span className="rail__session-count">{queueLabel(row)}</span>
                    <span className="rail__progress" aria-hidden="true">
                      <span className="rail__progress-track">
                        <span style={{ transform: `scaleX(${row.total ? row.yours / row.total : 0})` }} />
                      </span>
                      {row.total > 0 && row.yours === row.total && <FinalBarline className="rail__fine" height={8} />}
                    </span>
                  </SessionLink>
                ))}
                {rows.length > QUEUE_LIMIT && (
                  <Link to="/" className="rail__more">
                    All {rows.length} sessions
                  </Link>
                )}
              </>
            )}
          </section>
        )}

        {/* The dashboard lists open disagreements itself; say it once. */}
        {!collapsed && stats && !onDashboard && (
          <section className="rail__section" aria-labelledby="rail-open">
            <h2 id="rail-open">Open disagreements</h2>
            {open.length === 0 ? (
              <p className="rail__empty">None open.</p>
            ) : (
              open.map((row) => (
                <SessionLink key={row.id} row={row} active={location.pathname === `/sessions/${row.id}`}>
                  <span className="rail__session-count rail__session-count--pencil">
                    {row.open}
                    <span className="visually-hidden"> open</span>
                  </span>
                </SessionLink>
              ))
            )}
          </section>
        )}
      </div>

      <div className="rail__user">
        <Avatar email={you} title={you} />
        {!collapsed && <span className="rail__user-email">{you}</span>}
        <button type="button" className="rail__logout" onClick={onLogout} title="Log out" aria-label="Log out">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M15 17l5-5-5-5M20 12H9M12 19H6a2 2 0 01-2-2V7a2 2 0 012-2h6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </aside>
  )
}

function SessionLink({ row, active, children }) {
  return (
    <Link
      to={`/sessions/${row.id}`}
      className={`rail__session${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
      title={row.name}
    >
      <span className="rail__session-name">{row.name}</span>
      {children}
    </Link>
  )
}

// queueRows lists every session with your progress: first the ones that
// need you (items left to score or open disagreements), then the ones
// you've finished, then sessions with no items yet. Before the numbers
// arrive, names show on their own so the rail doesn't jump.
function queueRows(sessions, stats) {
  if (!sessions) return null
  const byId = new Map((stats?.perSession || []).map((s) => [s.id, s]))
  const rows = sessions.map((s) => byId.get(s.id) || { id: s.id, name: s.name, total: null, yours: 0, open: 0 })
  const rank = (r) => {
    if (r.total == null) return 1
    if (r.total === 0) return 2
    return r.total - r.yours > 0 || r.open > 0 ? 0 : 1
  }
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .map(({ r }) => r)
}

function queueLabel(row) {
  if (row.total == null) return ''
  if (row.total === 0) return 'no items'
  const left = row.total - row.yours
  return left === 0 ? 'all scored' : `${left} left`
}
