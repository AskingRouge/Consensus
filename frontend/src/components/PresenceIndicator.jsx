// Small colored initials badge for one reviewer, plus a row of them. Color
// is derived deterministically from the email so the same person always
// gets the same color across the app (and across page reloads) without
// storing anything. Kept clear of every colour that means something here:
// violet (you), burnt orange (disagreement), green (Live) and red (errors).
// The colours themselves are the --avatar-1…5 tokens in index.css.
const COLORS = [1, 2, 3, 4, 5].map((n) => `var(--avatar-${n})`)

function colorFor(email) {
  let hash = 0
  for (let i = 0; i < email.length; i++) hash = (hash * 31 + email.charCodeAt(i)) >>> 0
  return COLORS[hash % COLORS.length]
}

function initials(email) {
  const name = email.split('@')[0]
  return name.slice(0, 2).toUpperCase()
}

export function Avatar({ email, title }) {
  return (
    <span
      className="avatar"
      style={{ backgroundColor: colorFor(email) }}
      title={title || email}
      role="img"
      aria-label={title || email}
    >
      {initials(email)}
    </span>
  )
}

/**
 * Renders every reviewer currently present, filtered to those viewing
 * `itemId` (or, if itemId is undefined, everyone in the session).
 * `you` is the current user's email, shown with a "(you)" suffix in the
 * tooltip so it's obvious which badge is yours.
 */
export default function PresenceIndicator({ presence, itemId, you, emptyText = null }) {
  const inScope = itemId === undefined ? presence : presence.filter((p) => (p.item_id || '') === itemId)
  // One badge per person: a reviewer with two tabs open is still one person
  // here, as on the item rows. Keyed by email, so only someone actually
  // arriving mounts (and fades in) a new badge.
  const seen = new Set()
  const entries = inScope.filter((p) => !seen.has(p.reviewer_email) && seen.add(p.reviewer_email))

  if (entries.length === 0) {
    return emptyText ? <span className="presence-empty">{emptyText}</span> : null
  }

  return (
    <div className="presence-row">
      {entries.map((p) => (
        <Avatar
          key={p.reviewer_email}
          email={p.reviewer_email}
          title={p.reviewer_email === you ? `${p.reviewer_email} (you)` : p.reviewer_email}
        />
      ))}
    </div>
  )
}
