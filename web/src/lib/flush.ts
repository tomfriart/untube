import { options } from 'preact'

/** Draws the changes made by `update` before returning, so they can be measured. */
export function flush(update: () => void) {
  const before = options.debounceRendering
  let draw: (() => void) | undefined
  options.debounceRendering = f => { draw = f }
  try { update(); draw?.() } finally {
    if (before) options.debounceRendering = before; else delete options.debounceRendering
  }
}
