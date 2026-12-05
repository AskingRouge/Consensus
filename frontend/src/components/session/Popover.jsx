import { useEffect, useId, useRef, useState } from 'react'

// How long the panel takes to fade out; it is inert meanwhile, so it
// can't be clicked or tabbed into on its way out.
const EXIT_MS = 100

/**
 * A button that opens a small panel beneath it. Closes on Escape (focus
 * returns to the button), on a click or tap outside, when keyboard focus
 * moves on past it (so it never covers what you've tabbed to), or when
 * the panel calls close().
 */
export default function Popover({ label, className = 'btn', disabled, title, align = 'end', children }) {
  const [phase, setPhase] = useState('closed') // 'open' | 'closing' | 'closed'
  const open = phase === 'open'
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const id = useId()

  const close = () => setPhase((p) => (p === 'open' ? 'closing' : p))

  useEffect(() => {
    if (phase !== 'closing') return undefined
    const timer = setTimeout(() => setPhase((p) => (p === 'closing' ? 'closed' : p)), EXIT_MS)
    return () => clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (!open) return undefined
    function onPointer(e) {
      if (!rootRef.current?.contains(e.target)) close()
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div
      className="popover"
      ref={rootRef}
      onBlur={(e) => {
        // Only a move to somewhere else that takes focus. A click on the
        // panel's own text blurs with nowhere to go (or to a focusable
        // container around it), and the outside pointer handler covers
        // clicks elsewhere.
        const to = e.relatedTarget
        const root = rootRef.current
        if (to && root && !root.contains(to) && !to.contains(root)) close()
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        title={title}
        onClick={() => setPhase((p) => (p === 'open' ? 'closing' : 'open'))}
      >
        {label}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {phase !== 'closed' && (
        <div
          id={id}
          className={`popover__panel popover__panel--${align}${open ? '' : ' is-closing'}`}
          inert={!open || undefined}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  )
}
