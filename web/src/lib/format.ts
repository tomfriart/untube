const two = (n: number) => String(n).padStart(2, '0')

export function duration(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = Math.floor(seconds % 60)
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
export const views = (n: number | null | undefined): string => n ? `${compact.format(n)} ${n === 1 ? 'view' : 'views'}` : ''

export const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

/** Accepts YYYYMMDD (a plain day) and ISO instants; counts in the viewer's days. */
export function ago(date: string | null | undefined, now = new Date()): string {
  if (!date) return ''
  const d = /^\d{8}$/.test(date) ? new Date(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6)) : new Date(date)
  if (isNaN(+d)) return ''
  const midnight = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  const days = Math.round((midnight(now) - midnight(d)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  const [n, unit] = days < 30 ? [Math.floor(days / 7), 'week'] : days < 365 ? [Math.floor(days / 30), 'month'] : [Math.floor(days / 365), 'year']
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

/** An instant of the past day in hours and minutes, and before that in days. */
export function since(iso: string | null | undefined, now = new Date()): string {
  const min = Math.floor((+now - Date.parse(iso || '')) / 60000)
  if (isNaN(min)) return ''
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  return min < 1440 ? `${count(Math.floor(min / 60), 'hour', 'hours')} ago` : ago(iso, now)
}

const longDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
/** YYYYMMDD as "21 December 2026". */
export const day = (date: string | null | undefined): string => /^\d{8}$/.test(date ?? '') ? longDay.format(new Date(+date!.slice(0, 4), +date!.slice(4, 6) - 1, +date!.slice(6))) : ''

const oneDecimal = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })
export function bytes(n: number | null | undefined): string {
  let size = n || 0, i = 0
  while (size >= 1024 && i < 4) { size /= 1024; i++ }
  return `${oneDecimal.format(size)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`
}

export function watchTime(seconds: number | null | undefined): string {
  const min = Math.floor((seconds || 0) / 60), h = Math.floor(min / 60)
  return h ? `${h.toLocaleString('en')} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
/** An instant as "today at 14:02" or "3 June at 12:00", in the viewer's time. */
export function moment(iso: string | null | undefined, now = new Date()): string {
  const d = new Date(iso || NaN)
  if (isNaN(+d)) return ''
  const midnight = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  const near = { '-1': 'yesterday', 0: 'today', 1: 'tomorrow' }[String(Math.round((midnight(d) - midnight(now)) / 86400000))]
  const written = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
  return `${near ?? written.format(d)} at ${clock.format(d)}`
}
