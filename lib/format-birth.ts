/** Display helpers for birth details and timestamps. Client-safe. */
import { getLocale } from "@/lib/i18n/store"
import { intlTag } from "@/lib/i18n/translate"

/** "2004-06-08" → "08/06/2004" (day first, as used in India). */
export function formatBirthDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/** "05:45" or "05:45:30" → "05:45 AM". */
export function formatBirthTime(time: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time)
  if (!m) return time
  const h = Number(m[1])
  return `${String(h % 12 || 12).padStart(2, "0")}:${m[2]} ${h >= 12 ? "PM" : "AM"}`
}

/** A timestamp as a date in the given time zone, e.g. "12 Dec 2026". */
export function formatDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(intlTag(getLocale(), "en-GB"), { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso))
}

const SIGN_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
/** A sign's symbol, drawn as text rather than as an emoji. */
export const signGlyph = (sign?: string) => {
  const i = sign ? SIGN_NAMES.indexOf(sign) : -1
  return i < 0 ? "✦" : String.fromCodePoint(0x2648 + i) + "︎"
}
