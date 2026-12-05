import { forwardRef, useState } from 'react'
import { useArrived, useSettled } from '../hooks/useArrival'
import { dimLabel, formatValue, scoresOn } from '../lib/room'

const MOD = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform) ? '⌘' : 'Ctrl'

/**
 * One item's discussion thread: existing comments (oldest first) plus a
 * form to post a new one. Posting goes through the parent's onPost (which
 * calls the API and applies the result the same way a live WebSocket
 * comment would be applied), so this component only owns its own draft
 * text — not the comment list itself. The forwarded ref is the textarea,
 * so the session view's C shortcut can focus it; ⌘/Ctrl+Enter posts.
 */
const CommentThread = forwardRef(function CommentThread(
  { comments, you, split = [], scores = [], prompt, onPost },
  ref,
) {
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState(null)
  // The thread is keyed by item, so comments there when it opens are just
  // shown; one that comes in (or that you post) while it's open eases in.
  const settled = useSettled()

  async function post() {
    const trimmed = text.trim()
    if (!trimmed || posting) return

    setPosting(true)
    setError(null)
    try {
      await onPost(trimmed)
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="thread">
      {comments.length > 0 && (
        <NoteList settled={settled}>
          {comments.map((c) => (
            <Note key={c.id} comment={c} you={you} split={split} scores={scores} settled={settled} />
          ))}
        </NoteList>
      )}

      <form
        className="thread__form"
        onSubmit={(e) => {
          e.preventDefault()
          post()
        }}
      >
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              post()
            }
            if (e.key === 'Escape') e.currentTarget.blur()
          }}
          placeholder={comments.length ? 'Reply to the room' : prompt || 'Start the discussion'}
          aria-label="Add a comment"
          rows={2}
          disabled={posting}
          maxLength={4000}
        />
        {error && <p className="error-text small">{error}</p>}
        <div className="thread__actions">
          <span className="thread__hint">{MOD} Enter to post</span>
          <button type="submit" className="btn" disabled={posting || !text.trim()}>
            {posting ? 'Posting…' : 'Post'}
          </button>
        </div>
      </form>
    </div>
  )
})

export default CommentThread

// The list mounts with the thread's first comment; if that comment arrived
// live, the list's spacing opens with it instead of appearing at once.
function NoteList({ settled, children }) {
  const arrived = useArrived(settled)
  return <ol className={`thread__list${arrived ? ' is-arriving' : ''}`}>{children}</ol>
}

// A comment that arrives opens its own space as it fades in, so the reply
// box below glides down instead of jumping while you might be typing in it.
function Note({ comment: c, you, split, scores, settled }) {
  const arrived = useArrived(settled)
  const theirs = scoresOn(split, scores, c.author_email)
  return (
    <li className={`note${c.author_email === you ? ' is-you' : ''}${arrived ? ' is-arriving' : ''}`}>
      <div className="note__body">
        <div className="note__meta">
          <span className="note__author">{c.author_email === you ? 'You' : c.author_email.split('@')[0]}</span>
          {theirs.length > 0 && (
            // Where the author stands now on what the room is split on, so
            // "I dropped it to 2" reads without looking back at the staves.
            <span className="note__scores">
              <span className="note__mark" aria-hidden="true" />
              <span className="visually-hidden">Current score:</span>
              {theirs.map(({ dim, value }) => (
                <span key={dim.name} title={dim.name}>
                  {dimLabel(dim.name)} <strong>{formatValue(dim, value)}</strong>
                </span>
              ))}
            </span>
          )}
          <time dateTime={c.created_at}>{formatTime(c.created_at)}</time>
        </div>
        <p className="note__text">{c.text}</p>
      </div>
    </li>
  )
}

function formatTime(iso) {
  const date = new Date(iso)
  const sameDay = date.toDateString() === new Date().toDateString()
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
