import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import * as api from './api'
import AuthForm from './components/AuthForm'
import Dashboard from './components/Dashboard'
import Sidebar from './components/Sidebar'
import SessionView from './components/SessionView'

export default function App() {
  // undefined = still checking; null = logged out; string = the user's email
  const [you, setYou] = useState(undefined)

  useEffect(() => {
    api.me().then(
      (res) => setYou(res.email),
      () => setYou(null),
    )
  }, [])

  if (you === undefined) {
    return (
      <div className="app-loading" role="status">
        Loading…
      </div>
    )
  }

  const routes = (
    <Routes>
      <Route path="/login" element={you ? <Navigate to="/" replace /> : <AuthForm onAuthenticated={setYou} />} />
      <Route
        path="/"
        element={
          <RequireAuth you={you}>
            <Dashboard you={you} />
          </RequireAuth>
        }
      />
      <Route
        path="/sessions/:sessionId"
        element={
          <RequireAuth you={you}>
            <SessionViewPage you={you} />
          </RequireAuth>
        }
      />
    </Routes>
  )

  async function handleLogout() {
    await api.logout()
    setYou(null)
  }

  return (
    <BrowserRouter>
      {you ? (
        <div className="app-shell">
          <SkipLinks />
          <Sidebar you={you} onLogout={handleLogout} />
          <main className="app-main" id="main">
            {routes}
          </main>
        </div>
      ) : (
        routes
      )}
    </BrowserRouter>
  )
}

// The first stops on every page, ahead of the sidebar: one to the page
// itself and, in a session, one straight to your score.
function SkipLinks() {
  const { pathname } = useLocation()
  const jump = (id) => (e) => {
    e.preventDefault()
    // The score dock isn't there on the Overview or in an empty session.
    const target = document.getElementById(id) || document.getElementById('main')
    if (!target) return
    // The page itself takes focus only for this jump, so a click inside it
    // doesn't move focus to it afterwards.
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1')
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
    }
    target.focus()
  }
  return (
    <div className="skip-links">
      <a className="skip-link" href="#main" onClick={jump('main')}>
        Skip to content
      </a>
      {pathname.startsWith('/sessions/') && (
        <a className="skip-link" href="#your-score" onClick={jump('your-score')}>
          Skip to your score
        </a>
      )}
    </div>
  )
}

function RequireAuth({ you, children }) {
  const location = useLocation()
  if (!you) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return children
}

// Keyed by sessionId so switching from one session straight to another
// (e.g. via the sidebar's Recent list) remounts the view instead of
// re-rendering it in place — that's what makes the page-enter animation
// (and a clean reset of any in-progress local state) fire every time.
function SessionViewPage({ you }) {
  const { sessionId } = useParams()
  return <SessionView key={sessionId} you={you} />
}
