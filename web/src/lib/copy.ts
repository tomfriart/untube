/** Puts text on the clipboard, also over plain http, where pages have none. `near` is an element in the part of the page that is in use now. */
export async function copy(text: string, near: Element): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* not there, or not allowed */ }
  const field = document.createElement('textarea'), before = document.activeElement as HTMLElement | null
  Object.assign(field, { value: text, readOnly: true, className: 'sr' })
  field.style.fontSize = '16px' // iOS zooms in on smaller letters
  near.append(field)
  field.focus()
  field.setSelectionRange(0, text.length)
  try { return document.execCommand('copy') } catch { return false } finally { field.remove(); before?.focus() }
}
