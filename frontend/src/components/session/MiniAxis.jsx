import { deltaLabel, orderMarks } from '../../lib/room'

const W = 112
const AXIS_Y = 10
const STEP = 4.5
// How far a stack may climb above the axis and still sit inside its row:
// four dots at the full step. Taller stacks pack tighter instead.
const CLIMB = 3 * STEP

/**
 * One dimension of one item on a short axis: a dot per reviewer (you in
 * violet), stacked where values coincide, and a pencil underline across
 * the spread when it's past the threshold. Used by the Overview and the
 * dashboard.
 */
export default function MiniAxis({ dim, reading, you }) {
  if (reading.count === 0) return <span className="grid__none">—</span>
  const passFail = dim.type === 'pass_fail'
  const lo = passFail ? 0 : 1
  const hi = passFail ? 1 : dim.scale_max
  const x = (v) => 6 + ((v - lo) / Math.max(1, hi - lo)) * (W - 12)

  // Reviewers who gave the same value stack upward so none hides another.
  const tally = new Map()
  for (const m of reading.marks) tally.set(m.value, (tally.get(m.value) || 0) + 1)
  const tallest = Math.max(...tally.values())
  const step = tallest > 1 ? Math.min(STEP, CLIMB / (tallest - 1)) : STEP
  const seen = new Map()
  const dots = orderMarks(reading.marks, you).map((m) => {
    const n = seen.get(m.value) || 0
    seen.set(m.value, n + 1)
    return { ...m, cx: x(m.value), cy: AXIS_Y - n * step }
  })
  const label = deltaLabel(dim, reading)

  return (
    <span className={`cell${reading.over ? ' is-over' : ''}`}>
      <svg viewBox={`0 0 ${W} 22`} className="cell__axis" role="img" aria-label={cellLabel(dim, reading, you)}>
        <line className="cell__rule" x1={6} x2={W - 6} y1={AXIS_Y} y2={AXIS_Y} />
        <line className="cell__end" x1={6} x2={6} y1={AXIS_Y - 3} y2={AXIS_Y + 3} />
        <line className="cell__end" x1={W - 6} x2={W - 6} y1={AXIS_Y - 3} y2={AXIS_Y + 3} />
        {reading.over && reading.count > 1 && (
          <path
            className="cell__bracket"
            d={`M${x(reading.min)} ${AXIS_Y + 5} V${AXIS_Y + 9} H${x(reading.max)} V${AXIS_Y + 5}`}
          />
        )}
        {dots.map((d) => (
          <circle
            key={d.email}
            className={`cell__dot${d.email === you ? ' is-you' : ''}`}
            cx={d.cx}
            cy={d.cy}
            r={3.25}
          />
        ))}
      </svg>
      <span className="cell__delta">{label}</span>
    </span>
  )
}

function cellLabel(dim, reading, you) {
  const v = (n) => (dim.type === 'pass_fail' ? (n === 1 ? 'pass' : 'fail') : n)
  return reading.marks.map((m) => `${m.email === you ? 'you' : m.email} ${v(m.value)}`).join(', ')
}
