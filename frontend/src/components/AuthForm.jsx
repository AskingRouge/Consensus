import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../api'
import Logo from './Logo'

/**
 * Combined login/signup screen. There's no Google OAuth yet (see the
 * project README) — this is real username/password auth against the
 * backend, gated by its email allowlist.
 *
 * Beside the form, the indigo panel shows what the app does in its own
 * notation: two rubric dimensions as staves, three reviewers' marks, one
 * in unison and one split past the threshold and bracketed.
 */
export default function AuthForm({ onAuthenticated }) {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const result = mode === 'login' ? await api.login(email, password) : await api.signup(email, password)
      // flushSync forces the parent's `you` state update to commit before
      // we navigate. Without it, navigate()'s own (synchronous) history
      // update wins the race against the still-pending setYou, so
      // RequireAuth briefly re-evaluates with the *old* (unauthenticated)
      // value, bounces back to /login, and only then sees `you` update —
      // landing on "/" instead of the originally requested page.
      flushSync(() => onAuthenticated(result.email))
      navigate(searchParams.get('next') || '/', { replace: true })
    } catch (err) {
      setError(authMessage(err, mode))
    } finally {
      setSubmitting(false)
    }
  }

  function switchTo(next) {
    setMode(next)
    setError(null)
  }

  const signup = mode === 'signup'

  return (
    <div className="auth">
      <aside className="auth__panel" aria-hidden="true">
        <Logo size={30} className="auth__brand" />
        <div className="auth__specimen">
          <Specimen />
          <p className="auth__line">Score together. See exactly where you disagree.</p>
        </div>
        <p className="auth__foot">Collaborative review of LLM outputs</p>
      </aside>

      <main className="auth__main">
        <form className="auth__form" onSubmit={handleSubmit}>
          <Logo size={30} className="auth__brand auth__brand--small" />
          <h1>{signup ? 'Create your account' : 'Log in to Consensus'}</h1>
          <p className="auth__lead">
            {signup ? 'Use the email your team added to the approved list.' : 'Pick up your queue where you left it.'}
          </p>

          <div className="seg auth__seg" role="group" aria-label="Account">
            <button type="button" aria-pressed={!signup} onClick={() => switchTo('login')}>
              Log in
            </button>
            <button type="button" aria-pressed={signup} onClick={() => switchTo('signup')}>
              Sign up
            </button>
          </div>

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete={signup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={signup ? 8 : undefined}
              aria-describedby={signup ? 'password-hint' : undefined}
              required
            />
          </label>
          {signup && (
            <p className="field-hint" id="password-hint">
              At least 8 characters.
            </p>
          )}

          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn--primary auth__submit" disabled={submitting}>
            {submitting ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}
          </button>
        </form>
      </main>
    </div>
  )
}

// authMessage turns the server's auth errors into a sentence that says
// what went wrong and what to do about it.
function authMessage(err, mode) {
  switch (err.status) {
    case 401:
      return 'That email and password don’t match. Check both, or sign up if you haven’t made an account yet.'
    case 403:
      return 'This email isn’t on your team’s approved list. Ask whoever runs Consensus for your team to add it.'
    case 409:
      return 'There’s already an account for this email. Log in instead.'
    case 400:
      return err.message
    default:
      return mode === 'login'
        ? 'Couldn’t log in just now. Check your connection and try again.'
        : 'Couldn’t create the account just now. Check your connection and try again.'
  }
}

// Specimen: two staves drawn to the same rules as the session view, so
// the first thing you see is the app's own notation, not a stock picture.
const COLS = [150, 230, 310]
const WHO = ['You', 'MA', 'JO']
const STAVES = [
  { name: 'Retrieval Quality', note: 'unison', values: [4, 4, 4] },
  { name: 'Course-Scope Adherence', note: 'Δ3 ≥ 2', values: [2, 5, 4], over: true },
]

function Specimen() {
  const y = (v) => 14 + (5 - v) * 13
  return (
    <div className="specimen">
      {STAVES.map((s, si) => (
        <figure key={s.name} className="specimen__staff">
          <figcaption>
            <span>{s.name}</span>
            <span className={s.over ? 'is-over' : undefined}>{s.note}</span>
          </figcaption>
          <svg viewBox="0 0 360 94">
            {[5, 4, 3, 2, 1].map((v) => (
              <line key={v} className="specimen__line" x1="96" x2="350" y1={y(v)} y2={y(v)} />
            ))}
            {[5, 4, 3, 2, 1].map((v) => (
              <text key={`l${v}`} className="specimen__label" x="72" y={y(v) + 3.5} textAnchor="end">
                {v}
              </text>
            ))}
            {s.over && <path className="specimen__bracket" pathLength="1" d={`M92 ${y(5)} H84 V${y(2)} H92`} />}
            {s.values.map((v, i) => (
              <g key={i} style={{ transform: `translate(${COLS[i]}px, ${y(v)}px)` }}>
                <circle
                  className={`specimen__mark${i === 0 ? ' is-you' : ''}`}
                  r="7"
                  style={{ animationDelay: `${200 + si * 260 + i * 90}ms` }}
                />
              </g>
            ))}
            {WHO.map((w, i) => (
              <text
                key={w}
                className={`specimen__who${i === 0 ? ' is-you' : ''}`}
                x={COLS[i]}
                y="88"
                textAnchor="middle"
              >
                {w}
              </text>
            ))}
          </svg>
        </figure>
      ))}
    </div>
  )
}
