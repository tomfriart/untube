/** Arrow keys for a group of radio buttons that are direct children of one element. */
export function radioKeys<T>(options: readonly T[], value: unknown, onChange: (v: T) => void) {
  const current = Math.max(0, options.findIndex(v => v === value))
  return (v: T, i: number) => ({
    type: 'button' as const, role: 'radio' as const, 'aria-checked': v === value, tabIndex: i === current ? 0 : -1,
    onClick: () => { if (v !== value) onChange(v) },
    onKeyDown: (e: KeyboardEvent) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
      if (!step) return
      e.preventDefault()
      const n = (i + step + options.length) % options.length
      ;((e.currentTarget as HTMLElement).parentElement!.children[n] as HTMLElement).focus()
      if (options[n] !== value) onChange(options[n]!)
    },
  })
}
