const two = (n: number) => String(n).padStart(2, '0')
/** The viewer's calendar day (YYYYMMDD) and minutes ahead of UTC, for "Today". */
export function viewerDay(now = new Date()) {
  return { day: `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`, tz: String(-now.getTimezoneOffset()) }
}
