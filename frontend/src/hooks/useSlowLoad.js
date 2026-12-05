import { useEffect, useState } from 'react'

// Most loads here finish in a few milliseconds. A placeholder that shows
// for a frame or two and then fades into the real page reads as a flicker
// and makes a fast load feel slower, so placeholders wait this long first.
export const PLACEHOLDER_DELAY_MS = 150

/**
 * useSlowLoad tracks whether a load has been slow enough to show
 * placeholders. `placeholder` is true while `loading` has lasted longer
 * than `delay`; `reveal` is true once that slow load has finished, so the
 * content can fade in over the placeholder it replaces. A fast load shows
 * neither: the page is simply there.
 */
export function useSlowLoad(loading, delay = PLACEHOLDER_DELAY_MS) {
  const [state, setState] = useState({ loading, slow: false })
  if (state.loading !== loading) {
    // A new load starts out fast; a finished one keeps whether it was slow.
    setState({ loading, slow: loading ? false : state.slow })
  }
  useEffect(() => {
    if (!loading) return undefined
    const timer = setTimeout(() => setState((s) => (s.loading ? { ...s, slow: true } : s)), delay)
    return () => clearTimeout(timer)
  }, [loading, delay])
  return { placeholder: loading && state.slow, reveal: !loading && state.slow }
}
