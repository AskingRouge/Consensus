import * as api from '../api'

// Shared by the dashboard and the rail so both read the same numbers
// computed the same way. Everything comes from the listItems/listScores
// endpoints the rest of the app already uses; nothing is stored just for
// these figures.

// loadSessionData fetches every session's items and scores.
export async function loadSessionData(sessionsList) {
  return Promise.all(
    sessionsList.map(async (session) => {
      const [items, scores] = await Promise.all([api.listItems(session.id), api.listScores(session.id)])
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
