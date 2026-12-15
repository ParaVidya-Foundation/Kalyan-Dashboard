import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { BirthPlace } from "./astro/types"
import { getLocale } from "@/lib/i18n/store"
import { intlTag } from "@/lib/i18n/translate"

const NEW_DELHI: BirthPlace = { name: "New Delhi, India", latitude: 28.63576, longitude: 77.22445, timezone: "Asia/Kolkata" }

/** Place and date shared by the Panchang and Muhurta pages. The place is remembered; the date starts at today. */
export const useDayStore = create<{ place: BirthPlace; date: string | null; setPlace: (p: BirthPlace) => void; setDate: (d: string | null) => void }>()(
  persist((set) => ({ place: NEW_DELHI, date: null, setPlace: (place) => set({ place }), setDate: (date) => set({ date }) }), {
    name: "kalyan-panchang-place",
    partialize: ({ place }) => ({ place }),
  }),
)

/** The calendar date at a place, as YYYY-MM-DD. */
export const dateAt = (ms: number, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms)

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** "4:47 PM" to the nearest minute, followed by the date when it isn't the day shown. */
export function clock(iso: string, day: { date: string; place: BirthPlace }): string {
  const timeZone = day.place.timezone
  const ms = Math.round(Date.parse(iso) / 60000) * 60000
  const time = new Intl.DateTimeFormat(intlTag(getLocale(), "en-US"), { timeZone, hour: "numeric", minute: "2-digit" }).format(ms)
  return dateAt(ms, timeZone) === day.date ? time : `${time}, ${new Intl.DateTimeFormat(intlTag(getLocale(), "en-GB"), { timeZone, day: "numeric", month: "short" }).format(ms)}`
}
