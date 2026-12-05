import { useEffect, useState } from 'react'
import { useArrived } from '../../hooks/useArrival'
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
 *
 * Motion: a mark that changes value slides to its new line; a mark or
 * bracket that appears while the item is open (`settled`) lands or draws
 * itself, while one that was already there when you opened the item is
 * just drawn. `reveal(i)` gives column i's delay during a blind reveal,
 * so the room's marks land one after another and the bracket follows.
 */
export default function Staff({ dim, reading, columns, you, draft, threshold, width, settled, reveal }) {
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

        <Bracket
          d={
            reading.over && reading.count > 1
              ? `M${g.bracketX + 8} ${g.y(reading.max)} H${g.bracketX} V${g.y(reading.min)} H${g.bracketX + 8}`
              : null
          }
          settled={settled}
          delay={reveal ? reveal(columns.length) : 0}
        />

        {columns.map((email, i) => {
          const x = g.xs[i]
          const value = byEmail.get(email)
          const mine = email === you
          const showDraft = mine && draft !== undefined && draft !== value
          return (
            <g key={email}>
              {value !== undefined && (
                <Mark
                  x={x}
                  y={g.y(value)}
                  r={g.r}
                  mine={mine}
                  stale={showDraft}
                  settled={settled}
                  delay={reveal && !mine ? reveal(i) : 0}
                  title={`${mine ? 'You' : email}: ${valueText(value)}`}
                />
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

// One reviewer's mark. Its position slides when the value changes; it
// lands (scales up on a short, well-damped spring) only if it arrived
// while the item was open.
function Mark({ x, y, r, mine, stale, settled, delay, title }) {
  const arrived = useArrived(settled)
  const [landDelay] = useState(delay) // fixed at mount, like `arrived`
  return (
    <g className="staff__mark-pos" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <circle
        className={`staff__mark${mine ? ' is-you' : ''}${stale ? ' is-stale' : ''}${arrived ? ' is-arriving' : ''}`}
        style={arrived && landDelay ? { animationDelay: `${landDelay}ms` } : undefined}
        r={r}
      >
        <title>{title}</title>
      </circle>
    </g>
  )
}

// The disagreement bracket. It draws itself when the spread first passes
// the threshold, stretches or shrinks with the spread (via the CSS `d`
// property where the browser supports it; elsewhere it redraws in place),
// and fades out rather than vanishing when the spread closes.
const BRACKET_EXIT_MS = 160

function Bracket({ d, settled, delay }) {
  const [shown, setShown] = useState({ d, drawn: false, delay: 0 })
  if (d && d !== shown.d) {
    setShown(shown.d ? { ...shown, d } : { d, drawn: settled, delay: settled ? delay : 0 })
  }
  const leaving = !d && shown.d

  useEffect(() => {
    if (!leaving) return undefined
    const timer = setTimeout(() => setShown({ d: null, drawn: false, delay: 0 }), BRACKET_EXIT_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  if (!shown.d) return null
  return (
    <path
      className={`staff__bracket${shown.drawn ? ' is-drawing' : ''}${leaving ? ' is-leaving' : ''}`}
      pathLength="1"
      d={shown.d}
      style={{ d: `path("${shown.d}")`, animationDelay: shown.drawn && shown.delay ? `${shown.delay}ms` : undefined }}
    />
  )
}
