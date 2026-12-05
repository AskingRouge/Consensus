import { deltaLabel, formatNumber, initials, staffGeometry } from '../../lib/room'

/**
 * One rubric dimension drawn as a staff: a line per score value (or a
 * ruled axis for long scales), a column per reviewer, a mark where each
 * reviewer landed. Agreement reads as a level chord; a disagreement past
 * the threshold gets a pencil bracket from the lowest mark to the highest.
 *
 * `columns` is the same reviewer order on every staff of an item, so a
 * reviewer's marks line up down the panel. `draft` is your unsaved value:
 * a hollow ring that moves as you score and fills in when you submit.
 */
export default function Staff({ dim, reading, columns, you, draft, threshold, itemKey, width }) {
  const g = staffGeometry(dim, columns.length, width)
  const byEmail = new Map(reading.marks.map((m) => [m.email, m.value]))
  const label = deltaLabel(dim, reading)
  const passFail = dim.type === 'pass_fail'
  const valueText = (v) => (passFail ? (v === 1 ? 'Pass' : 'Fail') : formatNumber(v))

  let note = label
  if (label && label !== 'unison' && !passFail) {
    note = reading.over ? `${label} ≥ ${formatNumber(threshold)}` : `${label} · within`
  }

  const summary = reading.marks.length
    ? reading.marks.map((m) => `${m.email === you ? 'you' : m.email}: ${valueText(m.value)}`).join(', ')
    : 'no scores yet'

  return (
    <figure className={`staff${reading.over ? ' is-over' : ''}`}>
      <figcaption className="staff__head">
        <span className="staff__name">{dim.name}</span>
        {note && <span className={`staff__note${reading.over ? ' is-over' : ''}`}>{note}</span>}
      </figcaption>
      <svg
        className="staff__svg"
        viewBox={`0 0 ${g.width} ${g.total}`}
        role="img"
        aria-label={`${dim.name}: ${summary}`}
      >
        <g className="staff__lines">
          {g.lines.map((v) => (
            <line key={v} x1={g.left + 12} x2={g.right} y1={g.y(v)} y2={g.y(v)} />
          ))}
          {g.ticks.map((v) => (
            <line key={`t${v}`} className="staff__tick" x1={g.left + 12} x2={g.left + 17} y1={g.y(v)} y2={g.y(v)} />
          ))}
        </g>
        <g className="staff__labels">
          {g.labels.map((l) => (
            <text key={l.text} x={g.left - 14} y={g.y(l.value) + 4} textAnchor="end">
              {l.text}
            </text>
          ))}
        </g>

        {reading.over && reading.count > 1 && (
          <path
            key={`${itemKey}:${reading.min}:${reading.max}`}
            className="staff__bracket"
            pathLength="1"
            d={`M${g.bracketX + 8} ${g.y(reading.max)} H${g.bracketX} V${g.y(reading.min)} H${g.bracketX + 8}`}
          />
        )}

        {columns.map((email, i) => {
          const x = g.xs[i]
          const value = byEmail.get(email)
          const mine = email === you
          const showDraft = mine && draft !== undefined && draft !== value
          return (
            <g key={email}>
              {value !== undefined && (
                <g className="staff__mark-pos" style={{ transform: `translate(${x}px, ${g.y(value)}px)` }}>
                  <circle
                    key={`${itemKey}:${value}`}
                    className={`staff__mark${mine ? ' is-you' : ''}${showDraft ? ' is-stale' : ''}`}
                    r={g.r}
                  >
                    <title>{`${mine ? 'You' : email}: ${valueText(value)}`}</title>
                  </circle>
                </g>
              )}
              {mine && draft !== undefined && (
                <g
                  className={`staff__mark-pos staff__draft-pos${showDraft ? '' : ' is-hidden'}`}
                  style={{ transform: `translate(${x}px, ${g.y(draft)}px)` }}
                  aria-hidden="true"
                >
                  <circle className="staff__draft" r={g.r - 0.75} />
                </g>
              )}
              {g.showLabels && (
                <text
                  className={`staff__who${mine ? ' is-you' : ''}`}
                  x={x}
                  y={g.top + g.height + 16}
                  textAnchor="middle"
                >
                  {mine ? 'You' : initials(email)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
