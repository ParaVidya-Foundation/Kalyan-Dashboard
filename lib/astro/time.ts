/**
 * Civil time → UTC conversion using the IANA time-zone database built into the
 * JavaScript runtime (full ICU ships with Node 18+ and all modern browsers).
 * Historical offsets (e.g. India's +06:30 war time 1942–45, LMT before 1880s)
 * are handled by tzdb automatically.
 */

export interface LocalDateTime {
  year: number
  month: number // 1-12
  day: number
  hour: number
  minute: number
  second?: number
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      era: "short",
    })
    formatterCache.set(timeZone, f)
  }
  return f
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    getFormatter(timeZone)
    return true
  } catch {
    return false
  }
}

/** Offset of `timeZone` from UTC at instant `utcMs`, in minutes (east positive). */
export function tzOffsetMinutes(timeZone: string, utcMs: number): number {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0"
  let year = Number(get("year"))
  if (get("era") === "BC") year = 1 - year
  const asUtc = Date.UTC(
    year,
    Number(get("month")) - 1,
    Number(get("day")),
    Number(get("hour")),
    Number(get("minute")),
    Number(get("second")),
  )
  // Intl truncates to whole seconds, so compare against the floored instant.
  return (asUtc - Math.floor(utcMs / 1000) * 1000) / 60000
}

function wallClockMs(t: LocalDateTime): number {
  const d = new Date(0)
  d.setUTCFullYear(t.year, t.month - 1, t.day)
  d.setUTCHours(t.hour, t.minute, t.second ?? 0, 0)
  return d.getTime()
}

/**
 * Convert a wall-clock time in `timeZone` to a UTC Date.
 * For DST gaps the time is shifted forward; for overlaps the earlier instant is used.
 */
export function zonedTimeToUtc(t: LocalDateTime, timeZone: string): { utc: Date; offsetMinutes: number } {
  const wall = wallClockMs(t)
  const o1 = tzOffsetMinutes(timeZone, wall)
  const o2 = tzOffsetMinutes(timeZone, wall - o1 * 60000)
  const o3 = tzOffsetMinutes(timeZone, wall - o2 * 60000)
  const candidates = Array.from(new Set([o1, o2, o3]))
  const valid = candidates.filter((c) => tzOffsetMinutes(timeZone, wall - c * 60000) === c)
  // Overlap → earliest instant (largest offset). Gap → shift forward (smallest offset).
  const offset = valid.length > 0 ? Math.max(...valid) : Math.min(...candidates)
  const utc = wall - offset * 60000
  return { utc: new Date(utc), offsetMinutes: tzOffsetMinutes(timeZone, utc) }
}

/** Convert using a fixed UTC offset in minutes (east positive). */
export function fixedOffsetToUtc(t: LocalDateTime, offsetMinutes: number): Date {
  return new Date(wallClockMs(t) - offsetMinutes * 60000)
}

/** Wall-clock components of a UTC instant in a given time zone. */
export function utcToZoned(utc: Date, timeZone: string): LocalDateTime & { offsetMinutes: number } {
  const offsetMinutes = tzOffsetMinutes(timeZone, utc.getTime())
  const d = new Date(utc.getTime() + offsetMinutes * 60000)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    offsetMinutes,
  }
}

export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+"
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = Math.round(abs % 60)
  return `UTC${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

/** Julian Day (UT) of a JS Date. */
export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5
}

export function parseIsoDate(s: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const probe = new Date(Date.UTC(2000, month - 1, day))
  probe.setUTCFullYear(year)
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null
  return { year, month, day }
}

export function parseTime(s: string): { hour: number; minute: number; second: number } | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim())
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  const second = m[3] ? Number(m[3]) : 0
  if (hour > 23 || minute > 59 || second > 59) return null
  return { hour, minute, second }
}
