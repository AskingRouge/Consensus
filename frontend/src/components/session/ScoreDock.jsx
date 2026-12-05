const BUTTON_LIMIT = 10

/**
 * Your score for the open item, pinned to the bottom of the room. One row
 * per dimension; the active row is where number keys land. Scales up to
 * 10 get a button per value, longer ones a number field.
 */
export default function ScoreDock({
  rubric,
  draft,
  activeDim,
  onActivate,
  onSet,
  onSubmit,
  submitting,
  error,
  mine,
  complete,
  after,
}) {
  const scoredAt = mine ? new Date(mine.submitted_at) : null
  const time = scoredAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const idle = Boolean(after?.unchanged)
  const doneAll = idle && !after.hasNext
  let hint = 'Number keys score the highlighted row'
  if (doneAll) hint = `All ${after.total} scored · ${after.needDiscussion} need discussion`
  else if (after?.justRevealed) hint = 'Scores revealed · Enter for the next item'
  else if (idle) hint = `Scored ${time} · change a mark to update it`
  else if (scoredAt) hint = `Scored ${time} · edits overwrite`
  else if (complete && after?.willReveal) hint = 'Enter submits and shows the room · Enter again moves on'
  else if (complete) hint = 'Enter submits · Shift+Enter stays here'
  let action = mine ? 'Update & next' : 'Submit & next'
  if (after?.willReveal) action = 'Submit & reveal'
  if (doneAll) action = 'Open overview'
  else if (idle) action = 'Next unscored'
  return (
    <div className="dock" role="group" aria-label="Your score" id="your-score" tabIndex={-1}>
      <div className="dock__rows">
        {rubric.map((dim, i) => {
          const value = draft[dim.name]
          const active = i === activeDim
          return (
            <div key={dim.name} className={`dock__row${active ? ' is-active' : ''}`} onFocus={() => onActivate(i)}>
              <span className="dock__label" title={dim.name}>
                {shortLabel(dim.name)}
              </span>
              {dim.type === 'pass_fail' ? (
                <div className="dock__keys dock__keys--pf">
                  {[
                    { v: 1, text: 'Pass', key: 'P' },
                    { v: 0, text: 'Fail', key: 'F' },
                  ].map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      className={`dock__key${value === o.v ? ' is-on' : ''}`}
                      aria-pressed={value === o.v}
                      aria-label={`${dim.name}: ${o.text}`}
                      disabled={submitting}
                      onClick={() => onSet(i, o.v)}
                    >
                      <kbd>{o.key}</kbd> {o.text}
                    </button>
                  ))}
                </div>
              ) : dim.scale_max <= BUTTON_LIMIT ? (
                <div className="dock__keys" style={{ '--n': dim.scale_max }}>
                  {Array.from({ length: dim.scale_max }, (_, k) => k + 1).map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`dock__key${value === v ? ' is-on' : ''}`}
                      aria-pressed={value === v}
                      aria-label={`${dim.name}: ${v} of ${dim.scale_max}`}
                      disabled={submitting}
                      onClick={() => onSet(i, v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              ) : (
                <label className="dock__number">
                  <input
                    type="number"
                    min={1}
                    max={dim.scale_max}
                    step={1}
                    value={value ?? ''}
                    disabled={submitting}
                    aria-label={`${dim.name}, 1 to ${dim.scale_max}`}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (e.target.value === '') onSet(i, undefined, { stay: true })
                      else if (Number.isInteger(n) && n >= 1 && n <= dim.scale_max) onSet(i, n, { stay: true })
                    }}
                  />
                  <span>of {dim.scale_max}</span>
                </label>
              )}
            </div>
          )
        })}
      </div>
      {error && (
        <p className="dock__error" role="alert">
          {error}
        </p>
      )}
      <div className="dock__foot">
        <span className={`dock__hint${doneAll ? ' is-done' : ''}`}>{hint}</span>
        <button
          type="button"
          className={`btn dock__submit${idle ? '' : ' btn--primary'}`}
          disabled={!complete || submitting}
          onClick={() => onSubmit({ advance: true })}
          // A held Enter on the focused button would click it again and
          // again; only a fresh press counts.
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.repeat) e.preventDefault()
          }}
        >
          {submitting ? 'Saving…' : action}
          <kbd aria-hidden="true">↵</kbd>
        </button>
      </div>
    </div>
  )
}

// shortLabel keeps a dimension's label to what fits beside its keys:
// the first word, capitalised as given ("Course-Scope", "Safety").
function shortLabel(name) {
  return name.trim().split(/[\s/]+/)[0] || name
}
