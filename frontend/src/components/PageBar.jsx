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
 * Your progress through a batch: "7 / 12 scored by you", with a bar.
 */
export function Progress({ done, total, label = 'scored by you' }) {
  const fraction = total ? done / total : 0
  return (
    <div className="progress">
      <span className="progress__track" aria-hidden="true">
        <span style={{ transform: `scaleX(${fraction})` }} />
      </span>
      <span>
        <strong>{done}</strong> / {total} {label}
      </span>
    </div>
  )
}
