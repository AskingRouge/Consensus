import { useEffect, useState } from 'react'

// Motion in Consensus is for things that happen, not for things you open.
// A mark, comment or flag that mounts while its view is already on screen
// has just arrived (a score came in, someone replied) and may animate; one
// that mounts with the view (you opened an item, switched a filter) is
// simply there.

/**
 * useSettled is false on the render that opens `scope` (pass the item id,
 * say) and true from the next commit on, until `scope` changes again.
 */
export function useSettled(scope = null) {
  const [state, setState] = useState({ scope, settled: false })
  if (state.scope !== scope) setState({ scope, settled: false })
  // One extra render per opened view, on purpose: "settled" has to mean
  // "this view has been on screen", which is only known after a commit.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setState((s) => (s.scope === scope && !s.settled ? { scope, settled: true } : s))
  }, [scope])
  return state.scope === scope && state.settled
}

/** useArrived captures `settled` when the calling component mounts: true means it arrived. */
export function useArrived(settled) {
  const [arrived] = useState(settled)
  return arrived
}

/** True while the user has asked the system for less motion. */
export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
