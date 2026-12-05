import { forwardRef, useState } from 'react'

const MOD = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform) ? '⌘' : 'Ctrl'

/**
 * One item's discussion thread: existing comments (oldest first) plus a
 * form to post a new one. Posting goes through the parent's onPost (which
 * calls the API and applies the result the same way a live WebSocket
 * comment would be applied), so this component only owns its own draft
 * text — not the comment list itself. The forwarded ref is the textarea,
 * so the session view's C shortcut can focus it; ⌘/Ctrl+Enter posts.
 */
const CommentThread = forwardRef(function CommentThread({ comments, you, onPost }, ref) {
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState(null)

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
        <ol className="thread__list">
          {comments.map((c) => (
            <li key={c.id} className={`note${c.author_email === you ? ' is-you' : ''}`}>
              <div className="note__meta">
                <span className="note__author">{c.author_email === you ? 'You' : c.author_email.split('@')[0]}</span>
                <time dateTime={c.created_at}>{formatTime(c.created_at)}</time>
              </div>
              <p className="note__text">{c.text}</p>
            </li>
          ))}
        </ol>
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
          placeholder={comments.length ? 'Reply to the room' : 'Start the discussion'}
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

function formatTime(iso) {
  const date = new Date(iso)
  const sameDay = date.toDateString() === new Date().toDateString()
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
