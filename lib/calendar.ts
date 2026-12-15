/** Calendar arithmetic on YYYY-MM-DD dates. Works in UTC, so the visitor's time zone never moves a day. */
const at = (date: string) => new Date(`${date}T12:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)

export function shiftDate(date: string, days: number): string {
  const d = at(date)
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(date: string, months: number): string {
  const d = at(date)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return iso(d)
}

/** Every date of the month that `date` is in. */
export function monthDays(date: string): string[] {
  const days: string[] = []
  for (let d = `${date.slice(0, 7)}-01`; d.slice(0, 7) === date.slice(0, 7); d = shiftDate(d, 1)) days.push(d)
  return days
}

/** Weekday of the month's first day, with Sunday as 0. */
export const dayOffset = (date: string) => at(`${date.slice(0, 7)}-01`).getUTCDay()
