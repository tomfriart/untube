/** Browser storage that never throws: it may be blocked, full or hold old data. */
export function read<T>(key: string, fallback: T, check: (value: unknown) => value is T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return check(value) ? value : fallback
  } catch {
    return fallback
  }
}

const gone = new Set<string>()
export function write(key: string, value: unknown): void {
  if (gone.has(key)) return
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* kept for this visit only */ }
}

export function remove(key: string): void {
  try { localStorage.removeItem(key) } catch { /* there was nothing */ }
}

/** Takes something away for good: until the page is loaded anew nothing is stored under these names. */
export function forget(...keys: string[]): void {
  for (const key of keys) {
    gone.add(key)
    remove(key)
  }
}
