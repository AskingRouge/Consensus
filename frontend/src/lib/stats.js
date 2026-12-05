import * as api from '../api'

// Shared by the dashboard and the rail so both read the same numbers
// computed the same way. Everything comes from the listItems/listScores
// endpoints the rest of the app already uses; nothing is stored just for
// these figures.

// Both load on every page change, so each session's items and scores are
// kept for a short while and shared: a request already on its way is
// reused, and a session is fetched again once its copy is older than this
// or once something in it changes (see invalidateSession).
const FRESH_MS = 30_000
const cache = new Map() // session id -> { at, promise }
let listing = null

// listSessions is api.listSessions, with the rail and the dashboard
// sharing one request when they ask at the same moment.
export function listSessions() {
  if (!listing) listing = api.listSessions().finally(() => (listing = null))
  return listing
}

// invalidateSession drops a session's kept copy, after you or the room
// changed something in it, so the next load fetches it fresh.
export function invalidateSession(sessionId) {
  cache.delete(sessionId)
}

function sessionData(sessionId) {
  const kept = cache.get(sessionId)
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.promise
  const entry = {
    at: Date.now(),
    promise: Promise.all([api.listItems(sessionId), api.listScores(sessionId)]).then(([items, scores]) => ({
      items,
      scores,
    })),
  }
  cache.set(sessionId, entry)
  // A failed fetch isn't kept; the next load tries again.
  entry.promise.catch(() => {
    if (cache.get(sessionId) === entry) cache.delete(sessionId)
  })
  return entry.promise
}

// loadSessionData fetches every session's items and scores.
export async function loadSessionData(sessionsList) {
  return Promise.all(
    sessionsList.map(async (session) => {
      const { items, scores } = await sessionData(session.id)
      return { session, items, scores }
    }),
  )
}

export async function computeStats(sessionsList, you) {
  return summarize(await loadSessionData(sessionsList), you)
}

// summarize is the rail's view of the loaded data: per session, how far
// you are through it and how many open disagreements it has (items you
// can see that are flagged and not yet marked discussed).
export function summarize(loaded, you) {
  let totalPending = 0
  const perSession = loaded.map(({ session, items, scores }) => {
    const yours = new Set(scores.filter((s) => s.reviewer_email === you).map((s) => s.item_id))
    const scored = items.filter((i) => yours.has(i.id)).length
    totalPending += items.length - scored
    return {
      id: session.id,
      name: session.name,
      total: items.length,
      yours: scored,
      open: items.filter((i) => i.flagged && i.discussion?.status !== 'discussed').length,
    }
  })
  return { sessionCount: loaded.length, totalPending, perSession }
}
