import { useSyncExternalStore } from 'react'

// useMediaQuery reports whether a CSS media query matches, and re-renders
// when that changes.
export default function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
