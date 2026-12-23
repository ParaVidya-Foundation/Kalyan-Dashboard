import { z } from "zod"
import { placeSchema } from "@/lib/astro/schema"

/**
 * The Notification Centre's own notices: calendar, personal astrology, reminders and account security
 * (docs/notifications.md). Papers, followers and projects are in lib/connect/types.ts. Client-safe.
 */

/** A moment or a date inside a text. It is written out in the reader's language when shown. */
export type Value = string | number | { at: string } | { day: string }
/** English text with holes, translated when shown. */
export type Text = { k: string; v?: Record<string, Value> }
/** "sky": measured or fixed by the calendar. "tradition": what the tradition makes of it. "own": neither. */
export type Line = Text & { n: "sky" | "tradition" | "own" }
export type NoteData = { t?: Text; lines?: Line[]; tz: string; place?: string; date?: string }

export const PRIORITY = { low: 0, normal: 1, high: 2 } as const
export type Priority = (typeof PRIORITY)[keyof typeof PRIORITY]

/** What can be switched off. `where` says how it arrives. */
export const CATEGORIES = {
  panchang: { label: "Daily Panchang", desc: "Tithi, Nakshatra, Yoga, Karana, sunrise and sunset, in the daily summary." },
  muhurta: { label: "Good hours and hours to avoid", desc: "The best hours of the day, Rahu Kalam and Abhijit, in the daily summary." },
  festivals: { label: "Hindu festivals", desc: "On the day, and the evening before the big ones." },
  vrats: { label: "Vrat, Ekadashi, Purnima and Amavasya", desc: "On the day, and the evening before an Ekadashi." },
  holidays: { label: "Public holidays of India", desc: "National holidays and the holidays of central government offices." },
  birthday: { label: "Your birthday", desc: "A greeting, and your annual chart." },
  dasha: { label: "Your Dasha periods", desc: "A month before a Mahadasha changes, a week before an Antardasha changes, and on the day." },
  transits: { label: "Big planetary transits", desc: "When Saturn, Jupiter, or Rahu and Ketu change signs, and what house that is for you." },
  rahu: { label: "Rahu Kalam alert", desc: "Fifteen minutes before it begins, every day." },
} as const
export type Category = keyof typeof CATEGORIES
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as [Category, ...Category[]]
/** Everything starts switched on, except an alert that comes every day. */
export const OFF_AT_FIRST: Category[] = ["rahu"]
export const DAILY_LIMITS = [2, 4, 8] as const

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Please choose a time.")
export const settingsSchema = z.strictObject({
  off: z.array(z.enum(CATEGORY_KEYS)).max(CATEGORY_KEYS.length).transform((v) => [...new Set(v)]),
  summary: z.boolean(),
  summaryTime: clockTime,
  quiet: z.boolean(),
  quietFrom: clockTime,
  quietTo: clockTime,
  dailyLimit: z.union(DAILY_LIMITS.map((n) => z.literal(n))),
  /** Where the reader is now; null = the place of birth. */
  place: placeSchema.nullable(),
})
export type NoticeSettings = z.output<typeof settingsSchema>
export const DEFAULTS: NoticeSettings = { off: OFF_AT_FIRST, summary: true, summaryTime: "07:00", quiet: true, quietFrom: "22:00", quietTo: "07:00", dailyLimit: 4, place: null }

export const REPEATS = { none: "Once", daily: "Every day", weekly: "Every week", monthly: "Every month", yearly: "Every year" } as const
export type Repeat = keyof typeof REPEATS
export const LEADS = { 0: "At that time", 10: "10 minutes before", 30: "30 minutes before", 60: "1 hour before", 1440: "1 day before" } as const
export const MAX_REMINDERS = 50
/** `date` and `time` are clock time at `timezone`, so a daily reminder stays at the same hour when clocks change. */
export const reminderSchema = z.strictObject({
  title: z.string().trim().min(1, "Please say what to remind you of.").max(120, "Please use up to 120 characters."),
  date: z.iso.date("Please choose a date."),
  time: clockTime,
  timezone: placeSchema.shape.timezone,
  lead: z.union([z.literal(0), z.literal(10), z.literal(30), z.literal(60), z.literal(1440)]),
  repeat: z.enum(Object.keys(REPEATS) as [Repeat, ...Repeat[]]),
  kind: z.enum(["reminder", "muhurta"]),
  /** The end of a Muhurta window. */
  until: z.iso.datetime().nullable(),
})
export type ReminderInput = z.input<typeof reminderSchema>
export type Reminder = { id: string; title: string; kind: "reminder" | "muhurta"; at: string; timezone: string; lead: number; repeat: Repeat; until: string | null }

/** What the settings page is given. */
export type NoticeCentre = { settings: NoticeSettings; birthPlace: { name: string; timezone: string } | null; reminders: Reminder[] }

/** Groups of the history page. */
export const AREAS = { calendar: "Calendar", personal: "For you", reminders: "Reminders", work: "Research and people", account: "Account" } as const
export type Area = keyof typeof AREAS

/** What a notice says above its title (kinds from the database). */
export const NOTICE_KINDS: Record<string, string> = {
  cal_summary: "Daily summary", cal_today: "Today", cal_tomorrow: "Tomorrow", cal_rahu: "Traditional timing", own_birthday: "Your birthday", own_dasha: "Your Dasha", own_transit: "Planetary transit",
  reminder: "Your reminder", reminder_muhurta: "Your Muhurta reminder", security_signin: "New sign-in", security_password: "Account security",
}
