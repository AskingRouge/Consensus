import { forwardRef } from 'react'
import { splitPrompt } from '../../lib/room'
import CommentThread from '../CommentThread'
import { Avatar } from '../PresenceIndicator'

/**
 * The open item, set for reading: the question, the context the model
 * was given, the answer it produced, then the room's discussion of it.
 * With `discussion={false}` the discussion is left out, for the narrow
 * layout, which places it after the room instead.
 */
const Reading = forwardRef(function Reading(
  {
    item,
    rubric,
    scores,
    position,
    total,
    viewers,
    comments,
    you,
    onPrev,
    onNext,
    onPostComment,
    onShowKeys,
    discussion = true,
  },
  commentRef,
) {
  return (
    <article className="reading" aria-labelledby="reading-q">
      <div className="reading__nav">
        <div className="reading__step">
          <button
            type="button"
            className="icon-btn"
            onClick={onPrev}
            aria-label="Previous item (K)"
            title="Previous item (K)"
          >
            <Chevron dir="up" />
          </button>
          <button type="button" className="icon-btn" onClick={onNext} aria-label="Next item (J)" title="Next item (J)">
            <Chevron dir="down" />
          </button>
          <span>
            Item <strong>{position}</strong> of {total}
          </span>
        </div>
        <span className="reading__aside">
          {viewers.length > 0 && (
            <span className="reading__here">
              {viewers.map((v) => (
                <Avatar key={v.reviewer_email} email={v.reviewer_email} title={v.reviewer_email} />
              ))}
              <span>
                {viewers.length === 1 ? `${viewers[0].reviewer_email.split('@')[0]} is here` : `${viewers.length} here`}
              </span>
            </span>
          )}
          <button type="button" className="btn btn--text reading__keys" onClick={onShowKeys}>
            Shortcuts <kbd>?</kbd>
          </button>
        </span>
      </div>

      <h2 id="reading-q" className="reading__q">
        {item.question}
      </h2>

      <section className="reading__block" aria-labelledby="reading-ctx">
        <h3 id="reading-ctx">Retrieved context</h3>
        <div className="reading__context">
          <p>{item.retrieved_context}</p>
        </div>
      </section>

      <section className="reading__block" aria-labelledby="reading-ans">
        <h3 id="reading-ans">Generated answer</h3>
        <p className="reading__answer">{item.generated_answer}</p>
      </section>

      {discussion && (
        <Discussion
          ref={commentRef}
          item={item}
          rubric={rubric}
          scores={scores}
          comments={comments}
          you={you}
          onPostComment={onPostComment}
        />
      )}
    </article>
  )
})

export default Reading

/** The room's discussion of the open item, sealed until you've scored it in a blind session. */
export const Discussion = forwardRef(function Discussion(
  { item, rubric, scores, comments, you, onPostComment, className = '' },
  ref,
) {
  const sealed = Boolean(item.results_hidden)
  // The dimensions the room is split on. A discussed item keeps its split
  // too: the conversation that settled it still reads against the scores.
  const split = rubric.filter((d) => (item.disagreeing_dimensions || []).includes(d.name))
  const open = item.flagged && item.discussion?.status !== 'discussed'
  return (
    <section className={`reading__block reading__discussion ${className}`.trim()} aria-labelledby="reading-talk">
      <h3 id="reading-talk">
        Discussion{!sealed && comments.length > 0 && <span className="reading__count">{comments.length}</span>}
      </h3>
      {sealed ? (
        <p className="reading__sealed">The discussion opens once you&rsquo;ve scored this item.</p>
      ) : (
        /* Keyed by item so a half-written comment doesn't follow you to
           the next item. */
        <CommentThread
          key={item.id}
          ref={ref}
          comments={comments}
          you={you}
          split={split}
          scores={scores}
          prompt={open ? splitPrompt(split, scores, you) : null}
          onPost={(text) => onPostComment(item.id, text)}
        />
      )}
    </section>
  )
})

function Chevron({ dir }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={dir === 'up' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
