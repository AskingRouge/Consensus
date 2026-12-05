import { MAX_DIMENSIONS, MAX_SCALE } from '../lib/sessionOptions'

// The options a session is created with: its rubric, the disagreement
// threshold, and whether scoring is blind. The parent owns the state
// (see lib/sessionOptions.js) and sends it with createSession.

export default function SessionOptions({ value, onChange, disabled }) {
  const { rubric, threshold, blind } = value

  function setDim(index, patch) {
    onChange({ ...value, rubric: rubric.map((d, i) => (i === index ? { ...d, ...patch } : d)) })
  }

  return (
    <div className="session-options">
      <fieldset className="session-options__group" disabled={disabled}>
        <legend>Rubric</legend>
        {rubric.map((dim, i) => (
          <div className="rubric-row" key={i}>
            <input
              type="text"
              aria-label={`Dimension ${i + 1} name`}
              placeholder="Dimension name"
              value={dim.name}
              maxLength={80}
              onChange={(e) => setDim(i, { name: e.target.value })}
            />
            <select
              aria-label={`Dimension ${i + 1} type`}
              value={dim.type}
              onChange={(e) =>
                setDim(
                  i,
                  e.target.value === 'scale' ? { type: 'scale', scale_max: dim.scale_max || 5 } : { type: 'pass_fail' },
                )
              }
            >
              <option value="scale">Scale</option>
              <option value="pass_fail">Pass / fail</option>
            </select>
            {dim.type === 'scale' ? (
              <label className="rubric-row__max">
                1 to
                <input
                  type="number"
                  min={2}
                  max={MAX_SCALE}
                  aria-label={`Dimension ${i + 1} top score`}
                  value={dim.scale_max}
                  onChange={(e) => setDim(i, { scale_max: e.target.value })}
                />
              </label>
            ) : (
              <span className="rubric-row__max" />
            )}
            <button
              type="button"
              className="btn btn--text"
              aria-label={`Remove ${dim.name || `dimension ${i + 1}`}`}
              disabled={rubric.length === 1}
              onClick={() => onChange({ ...value, rubric: rubric.filter((_, j) => j !== i) })}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn--secondary"
          disabled={rubric.length >= MAX_DIMENSIONS}
          onClick={() => onChange({ ...value, rubric: [...rubric, { name: '', type: 'scale', scale_max: 5 }] })}
        >
          + Add dimension
        </button>
      </fieldset>

      <fieldset className="session-options__group" disabled={disabled}>
        <legend>Disagreement</legend>
        <label className="session-options__inline">
          Flag an item when two scores on a scale differ by
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={threshold}
            aria-label="Disagreement threshold"
            onChange={(e) => onChange({ ...value, threshold: e.target.value })}
          />
          or more.
        </label>
        <p className="muted small">Pass / fail dimensions are flagged whenever reviewers split.</p>
      </fieldset>

      <fieldset className="session-options__group" disabled={disabled}>
        <legend>Blind scoring</legend>
        <label className="session-options__check">
          <input type="checkbox" checked={blind} onChange={(e) => onChange({ ...value, blind: e.target.checked })} />
          <span>
            Hide other reviewers&rsquo; scores, the disagreement flag and comments on an item until you&rsquo;ve scored
            it yourself.
            <span className="muted small"> On by default. You can turn it off until the first score is in.</span>
          </span>
        </label>
      </fieldset>
    </div>
  )
}
