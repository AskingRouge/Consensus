// Thin wrapper around the backend REST API. Every call sends cookies
// (credentials: 'include') so the session cookie set by /api/auth/login
// or /api/auth/signup rides along automatically — there's no token to
// manage on the frontend at all.

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080'

class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

// The backend's errors are short lowercase phrases ("session not found");
// shown to people they read as sentences.
function sentence(text) {
  if (!text) return text
  const s = text.charAt(0).toUpperCase() + text.slice(1)
  return /[.!?]$/.test(s) ? s : `${s}.`
}

async function request(path, options = {}) {
  // FormData sets its own multipart Content-Type (with boundary) — don't
  // override it. Computed after the ...options spread so it always wins
  // regardless of what options contains.
  const isFormData = options.body instanceof FormData
  const headers = isFormData ? options.headers : { 'Content-Type': 'application/json', ...options.headers }

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options,
      headers,
    })
  } catch {
    throw new ApiError('Couldn’t reach the server. Check your connection and try again.', 0)
  }

  if (res.status === 204) return null

  const isJson = res.headers.get('content-type')?.includes('application/json')
  const data = isJson ? await res.json() : null

  if (!res.ok) {
    throw new ApiError(
      sentence(data?.error) || `Something went wrong on the server (${res.status}). Try again.`,
      res.status,
    )
  }
  return data
}

const get = (path) => request(path)
const post = (path, body) => request(path, { method: 'POST', body: body != null ? JSON.stringify(body) : undefined })

// --- Auth ---
export const signup = (email, password) => post('/api/auth/signup', { email, password })
export const login = (email, password) => post('/api/auth/login', { email, password })
export const logout = () => post('/api/auth/logout')
export const me = () => get('/api/auth/me')

// --- Sessions ---
export const listSessions = () => get('/api/sessions')
// options: { rubric, disagreement_threshold, blind }, each optional.
export const createSession = (name, options = {}) => post('/api/sessions', { name, ...options })
export const getSession = (sessionId) => get(`/api/sessions/${sessionId}`)

// setBlind turns blind scoring on or off. Only the session's creator can,
// and only before the first score; returns the updated session.
export const setBlind = (sessionId, blind) =>
  request(`/api/sessions/${sessionId}/blind`, { method: 'PUT', body: JSON.stringify({ blind }) })

// inviteMember grants an allowlisted teammate access to this session —
// sessions are private to their members until invited.
export const inviteMember = (sessionId, email) => post(`/api/sessions/${sessionId}/invite`, { email })

// --- Items ---
export const listItems = (sessionId) => get(`/api/sessions/${sessionId}/items`)

export function uploadItems(sessionId, file) {
  const form = new FormData()
  form.append('file', file)
  return request(`/api/sessions/${sessionId}/items/upload`, { method: 'POST', body: form })
}

// --- Scores ---
// listScores returns every score in the session (all items, all
// reviewers) — the caller groups them by item itself. In a blind session,
// others' scores on items you haven't scored come back as
// { hidden: true } with no rubric_scores.
export const listScores = (sessionId) => get(`/api/sessions/${sessionId}/scores`)

// submitScore creates or overwrites the caller's score for one item.
// rubricScores is {[dimensionName]: number}, covering every rubric
// dimension. Returns { score, flagged, disagreeing_dimensions, discussion }.
// In a blind session the live score_update for an item you haven't scored
// is { score, hidden: true } instead.
export const submitScore = (sessionId, itemId, rubricScores) =>
  post(`/api/sessions/${sessionId}/items/${itemId}/scores`, { rubric_scores: rubricScores })

// --- Comments ---
// listComments returns every comment in the session, oldest first — the
// caller groups them by item itself.
export const listComments = (sessionId) => get(`/api/sessions/${sessionId}/comments`)

export const createComment = (sessionId, itemId, text) =>
  post(`/api/sessions/${sessionId}/items/${itemId}/comments`, { text })

// --- Discussion ---
// setDiscussion marks a flagged item discussed (true) or reopens it
// (false). Scores and the flag are untouched. Returns the updated item.
export const setDiscussion = (sessionId, itemId, discussed) =>
  request(`/api/sessions/${sessionId}/items/${itemId}/discussion`, {
    method: 'PUT',
    body: JSON.stringify({ discussed }),
  })

export { ApiError }
