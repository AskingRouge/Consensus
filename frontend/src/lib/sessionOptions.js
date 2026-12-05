// Form state for the options a session is created with (rubric,
// disagreement threshold, blind scoring), shared by Dashboard and
// SessionOptions. The server validates everything again.

export const DEFAULT_RUBRIC = [
  { name: 'Retrieval Quality', type: 'scale', scale_max: 5 },
  { name: 'Course-Scope Adherence', type: 'scale', scale_max: 5 },
  { name: 'Safety/Appropriateness', type: 'pass_fail' },
]

export function defaultSessionOptions() {
  return { rubric: DEFAULT_RUBRIC.map((d) => ({ ...d })), threshold: '2', blind: true }
}

export const MAX_DIMENSIONS = 20
export const MAX_SCALE = 100

// optionsError returns what's wrong with the options, or null. It mirrors
// the server's checks so most mistakes are caught before a round trip.
export function optionsError({ rubric, threshold }) {
  if (rubric.length === 0) return 'Add at least one rubric dimension.'
  const seen = new Set()
  for (const dim of rubric) {
    const name = dim.name.trim()
    if (!name) return 'Every rubric dimension needs a name.'
    if (seen.has(name.toLowerCase())) return `"${name}" appears more than once.`
    seen.add(name.toLowerCase())
    if (dim.type === 'scale') {
      const max = Number(dim.scale_max)
      if (!Number.isInteger(max) || max < 2 || max > MAX_SCALE)
        return `"${name}" needs a top score from 2 to ${MAX_SCALE}.`
    }
  }
  const t = Number(threshold)
  if (!(t > 0)) return 'The disagreement threshold must be greater than 0.'
  return null
}

// toRequest turns the form state into createSession's options argument.
export function toRequest({ rubric, threshold, blind }) {
  return {
    rubric: rubric.map((d) =>
      d.type === 'scale'
        ? { name: d.name.trim(), type: 'scale', scale_max: Number(d.scale_max) }
        : { name: d.name.trim(), type: 'pass_fail' },
    ),
    disagreement_threshold: Number(threshold),
    blind,
  }
}
