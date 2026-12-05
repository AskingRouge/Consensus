import { Link } from 'react-router-dom'

/**
 * The header every page shares: an optional crumb back to the dashboard,
 * the page title with any status beside it, and the page's own controls
 * on the right. It sticks to the top while the page scrolls.
 */
export default function PageBar({ title, crumb, status, children }) {
  return (
    <header className="page-bar">
      <div className="page-bar__title">
        {crumb && (
          <>
            <Link to={crumb.to} className="page-bar__crumb">
              {crumb.label}
            </Link>
            <span className="page-bar__sep" aria-hidden="true">
              /
            </span>
          </>
        )}
        <h1 title={typeof title === 'string' ? title : undefined}>{title}</h1>
        {status}
      </div>
      {children && <div className="page-bar__aside">{children}</div>}
    </header>
  )
}

/**
 * Your progress through a batch: "7 / 12 scored by you", with a bar. Once
 * you've scored every item the bar ends in a final barline.
 */
export function Progress({ done, total, label = 'scored by you' }) {
  const fraction = total ? done / total : 0
  const complete = total > 0 && done === total
  return (
    <div className={`progress${complete ? ' is-complete' : ''}`}>
      <span className="progress__line" aria-hidden="true">
        <span className="progress__track">
          <span style={{ transform: `scaleX(${fraction})` }} />
        </span>
        {complete && <FinalBarline className="progress__fine" />}
      </span>
      <span>
        <strong>{done}</strong> / {total} {label}
      </span>
    </div>
  )
}

/**
 * The double bar that ends a piece of music, a thin line then a thick
 * one: here it ends your pass through a batch once you've scored every
 * item. Drawn in currentColor.
 */
export function FinalBarline({ className, height = 12 }) {
  return (
    <svg className={className} width="5" height={height} viewBox={`0 0 5 ${height}`} aria-hidden="true">
      <rect x="0" y="0" width="1" height={height} fill="currentColor" />
      <rect x="2.5" y="0" width="2.5" height={height} fill="currentColor" />
    </svg>
  )
}
