import { DAYS, NUMBERS } from './words'
import { msg } from './words'

const two = (n: number) => String(n).padStart(2, '0')

export function duration(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = Math.floor(seconds % 60)
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

const compact = new Intl.NumberFormat(NUMBERS, { notation: 'compact', maximumFractionDigits: 1 })
export const views = (n: number | null | undefined): string => n ? `${compact.format(n)} ${n === 1 ? msg`view` : msg`views`}` : ''

/** A number as one writes it. */
export const num = (n: number): string => n.toLocaleString(NUMBERS)
export const count = (n: number, one: string, many: string): string => `${num(n)} ${n === 1 ? one : many}`
/** So many minutes, or whole hours. */
export const span = (minutes: number): string => minutes % 60 ? count(minutes, msg`minute`, msg`minutes`) : count(minutes / 60, msg`hour`, msg`hours`)

/** Accepts YYYYMMDD (a plain day) and ISO instants; counts in the viewer's days. */
export function ago(date: string | null | undefined, now = new Date()): string {
  if (!date) return ''
  const d = /^\d{8}$/.test(date) ? new Date(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6)) : new Date(date)
  if (isNaN(+d)) return ''
  const days = Math.round((midnight(now) - midnight(d)) / 86400000)
  if (days <= 0) return msg`today`
  if (days === 1) return msg`yesterday`
  if (days < 7) return msg`${days} days ago`
  return msg`${days < 30 ? count(Math.floor(days / 7), msg`week`, msg`weeks`) : days < 365 ? count(Math.floor(days / 30), msg`month`, msg`months`) : count(Math.floor(days / 365), msg`year`, msg`years`)} ago`
}

/** An instant of the past day in hours and minutes, and before that in days. */
export function since(iso: string | null | undefined, now = new Date()): string {
  const min = Math.floor((+now - Date.parse(iso || '')) / 60000)
  if (isNaN(min)) return ''
  if (min < 1) return msg`just now`
  if (min < 60) return msg`${min} min ago`
  return min < 1440 ? msg`${count(Math.floor(min / 60), msg`hour`, msg`hours`)} ago` : ago(iso, now)
}

const longDay = new Intl.DateTimeFormat(DAYS, { day: 'numeric', month: 'long', year: 'numeric' })
/** YYYYMMDD as "21 December 2026". */
export const day = (date: string | null | undefined): string => /^\d{8}$/.test(date ?? '') ? longDay.format(new Date(+date!.slice(0, 4), +date!.slice(4, 6) - 1, +date!.slice(6))) : ''

const oneDecimal = new Intl.NumberFormat(NUMBERS, { maximumFractionDigits: 1 }), twoDecimals = new Intl.NumberFormat(NUMBERS, { maximumFractionDigits: 2 })
export const decimal = (n: number): string => twoDecimals.format(n)
export function bytes(n: number | null | undefined): string {
  let size = n || 0, i = 0
  while (size >= 1024 && i < 4) { size /= 1024; i++ }
  return `${oneDecimal.format(size)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`
}
/** What somebody uses of the most they may have, in GB: "12 of 50 GB", "640 MB of 50 GB", or without a limit "12 GB". */
export function ofSpace(used: number, most: number): string {
  const has = used ? bytes(used) : '0 GB'
  return most ? msg`${has.replace(/ GB$/, '')} of ${num(most)} GB` : has
}

export function watchTime(seconds: number | null | undefined): string {
  const min = Math.floor((seconds || 0) / 60), h = Math.floor(min / 60)
  return h ? `${msg`${num(h)} h`}${min % 60 ? msg` ${min % 60} min` : ''}` : msg`${min} min`
}

const midnight = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
/** The day of an instant: "today", "yesterday", "tomorrow", or "3 June". */
function dayOf(d: Date, now: Date): string {
  const near = { '-1': msg`yesterday`, 0: msg`today`, 1: msg`tomorrow` }[String(Math.round((midnight(d) - midnight(now)) / 86400000))]
  return near ?? new Intl.DateTimeFormat(DAYS, { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }).format(d)
}
/** The day of an instant in a sentence: "yesterday", "on 3 June". */
export function onDay(iso: string, now = new Date()): string {
  const d = new Date(iso || NaN)
  if (isNaN(+d)) return ''
  const day = dayOf(d, now)
  return /^\d/.test(day) ? msg`on ${day}` : day
}
/** The same without "on", as after "since". */
export const theDay = (iso: string, now = new Date()) => dayOf(new Date(iso), now)
/** When something that waits for its end goes: "tomorrow", "on 3 June"; UnTube looks once an hour. */
export function leaves(iso: string, now = new Date()): string {
  return new Date(iso || NaN) <= now ? msg`within the hour` : onDay(iso, now)
}

const clock = new Intl.DateTimeFormat(DAYS, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
/** An instant as "today at 14:02" or "3 June at 12:00", in the viewer's time. */
export function moment(iso: string | null | undefined, now = new Date()): string {
  const d = new Date(iso || NaN)
  if (isNaN(+d)) return ''
  return msg`${dayOf(d, now)} at ${clock.format(d)}`
}
