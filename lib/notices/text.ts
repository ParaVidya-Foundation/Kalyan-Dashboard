import type { Params } from "@/lib/i18n/translate"
import type { Text, Value } from "./types"

type Tr = (text: string, params?: Params) => string
const DAY = 86_400_000

/** The calendar date of a moment, as YYYY-MM-DD. */
const dateOf = (ms: number, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms)

/**
 * A stored text written out: holes are filled with translated words, and with times in the zone the notice was made
 * for, whatever zone the reader's device is in. `date` is the day the notice is about: times on it need no date.
 */
export function writeText(t: Text, tz: string, tr: Tr = (text, params) => fill(text, params), tag = "en-GB", date?: string): string {
  const write = (v: Value): string | number => {
    if (typeof v !== "object") return v
    if ("day" in v) return new Intl.DateTimeFormat(tag, { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", ...(Math.abs(Date.parse(v.day) - Date.now()) > 300 * DAY && { year: "numeric" }) }).format(Date.parse(`${v.day}T12:00:00Z`))
    const ms = Math.round(Date.parse(v.at) / 60_000) * 60_000
    const time = new Intl.DateTimeFormat(tag === "en-GB" ? "en-US" : tag, { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(ms)
    return date && dateOf(ms, tz) === date ? time : `${time}, ${new Intl.DateTimeFormat(tag, { timeZone: tz, day: "numeric", month: "short" }).format(ms)}`
  }
  return tr(t.k, t.v && Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, typeof v === "string" ? tr(v) : write(v)])))
}
const fill = (text: string, params?: Params) => text.replace(/\{(\w+)\}/g, (hole, name) => String(params?.[name] ?? hole))
/** English, for places without a reader: the stored title and the copy of one's data. */
export const plainText = (t: Text, tz: string) => writeText(t, tz)
