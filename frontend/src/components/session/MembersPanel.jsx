import { useState } from 'react'
import { formatNumber } from '../../lib/room'
import { Avatar } from '../PresenceIndicator'

/**
 * Who's in the session and how it's set up: members (with who's here
 * now), an invite field, the rubric and threshold, and — for the creator,
 * until the first score — the blind-scoring switch.
 */
export default function MembersPanel({ session, you, presence, onInvite, canToggleBlind, onToggleBlind, blindError }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [invited, setInvited] = useState(null)
  const here = new Set(presence.map((p) => p.reviewer_email))

  async function submit(e) {
    e.preventDefault()
    const value = email.trim()
    if (!value) return
    setBusy(true)
    setError(null)
    setInvited(null)
    try {
      await onInvite(value)
      setEmail('')
      setInvited(value)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="members">
      <h2 className="members__title">Members</h2>
      <ul className="members__list">
        {session.members.map((m) => (
          <li key={m}>
            <Avatar email={m} />
            <span className="members__email" title={m}>
              {m}
            </span>
            <span className="members__tag">
              {[m === you && 'you', m === session.created_by && 'created it', here.has(m) && m !== you && 'here now']
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>

      <form className="members__invite" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="invite-email">
          Invite by email
        </label>
        <input
          id="invite-email"
          type="email"
          placeholder="teammate@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="btn" disabled={busy || !email.trim()}>
          {busy ? 'Inviting…' : 'Invite'}
        </button>
      </form>
      {error && <p className="error-text small">{error}</p>}
      {invited && (
        <p className="members__ok" role="status">
          Added {invited}.
        </p>
      )}

      <h2 className="members__title">Rubric</h2>
      <dl className="members__rubric">
        {session.rubric.map((dim) => (
          <div key={dim.name}>
            <dt>{dim.name}</dt>
            <dd>{dim.type === 'pass_fail' ? 'Pass / fail' : `1–${dim.scale_max}`}</dd>
          </div>
        ))}
        <div>
          <dt>Flag at a spread of</dt>
          <dd>Δ{formatNumber(session.disagreement_threshold)} or more</dd>
        </div>
      </dl>

      {canToggleBlind ? (
        <label className="members__blind">
          <input type="checkbox" checked={session.blind} onChange={(e) => onToggleBlind(e.target.checked)} />
          <span>
            Blind scoring
            <small>Reviewers see others&rsquo; marks only after scoring. Locks at the first score.</small>
          </span>
        </label>
      ) : (
        <p className="members__note">
          {session.blind ? 'Blind scoring is on' : 'Blind scoring is off'}
          {session.created_by === you ? ', locked since the first score.' : '.'}
        </p>
      )}
      {blindError && <p className="error-text small">{blindError}</p>}
    </div>
  )
}
