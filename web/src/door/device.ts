import { msg } from '../lib/words'

/** What this device is called in the list of one's devices. */
export function thisDevice(agent = navigator.userAgent, fingers = navigator.maxTouchPoints): { name: string; kind: 'phone' | 'tablet' | 'computer' } {
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && fingers > 1)) return { name: 'iPad', kind: 'tablet' }
  if (/iPhone/.test(agent)) return { name: 'iPhone', kind: 'phone' }
  if (/Android/.test(agent)) return /Mobile/.test(agent) ? { name: 'Android phone', kind: 'phone' } : { name: 'Android tablet', kind: 'tablet' }
  return { name: /Windows/.test(agent) ? 'Windows computer' : /CrOS/.test(agent) ? 'Chromebook' : /Macintosh/.test(agent) ? 'Mac' : /Linux/.test(agent) ? 'Linux computer' : 'Computer', kind: 'computer' }
}
/** Kept in English: whoever reads it gets it in their own language. */
export function calledHere(name: string): string {
  const all: Record<string, string> = { 'Android phone': msg`Android phone`, 'Android tablet': msg`Android tablet`, 'Windows computer': msg`Windows computer`, 'Linux computer': msg`Linux computer`, Computer: msg`Computer` }
  return all[name] ?? name
}
