/** What a page says, in the order it says it: names for screen readers, what is filled in, and texts. */
export function drawn(from: Element): string[] {
  const said: string[] = []
  const walk = (n: Node) => {
    if (n.nodeType === 3) { const t = n.textContent!.replace(/\s+/g, ' ').trim(); if (t) said.push(t); return }
    if (!(n instanceof Element) || n.tagName === 'svg') return
    const name = n.getAttribute('aria-label'), state = n.getAttribute('aria-checked') ?? n.getAttribute('aria-pressed')
    if (name) said.push(`[${name}]${state ? ` ${state}` : ''}`)
    if (n instanceof HTMLInputElement) said.push(`= ${n.value}`)
    n.childNodes.forEach(walk)
  }
  walk(from)
  return said
}
