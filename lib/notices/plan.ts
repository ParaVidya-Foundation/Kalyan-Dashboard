import { shiftDate } from "@/lib/calendar"
import { computeBirthChart } from "@/lib/astro/chart"
import { NEW_DELHI } from "@/lib/astro/default-place"
import { NAKSHATRA_SPAN, SIGNS, type PlanetId } from "@/lib/astro/constants"
import { vimshottariChildren, type DashaPeriod } from "@/lib/astro/dasha"
import { computeDay, type DayPanchang } from "@/lib/astro/day"
import { findSignIngresses, siderealLongitude } from "@/lib/astro/ephemeris"
import { festivalsBetween, type Festival } from "@/lib/astro/festivals"
import { holidaysOn } from "@/lib/astro/holidays"
import { gradeDay, type Person } from "@/lib/astro/muhurta"
import { utcToZoned, zonedTimeToUtc } from "@/lib/astro/time"
import type { BirthInput, BirthPlace, ChartOptions } from "@/lib/astro/types"
import { plainText } from "./text"
import { PRIORITY, type Category, type Line, type NoteData, type NoticeSettings, type Priority, type Text } from "./types"

/**
 * Works out what one person should hear about in the coming days. Pure: the same person, settings and moment always
 * give the same notices with the same keys, so planning again never repeats anything (the database keeps one notice
 * per key). Runs on the server only.
 */
export interface PlannedNotice {
  /** One notice per person and key, ever. */
  key: string
  kind: string
  title: string
  href: string
  data: NoteData
  priority: Priority
  due: string
  /** Too late to be useful after this. */
  expires: string
  /** An unread notice of the same group makes way for this one. */
  grp: string | null
}
export type Subject = { settings: NoticeSettings; birth: { input: BirthInput; options?: ChartOptions } | null }

export const HORIZON_DAYS = 3
const MINUTE = 60_000
const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()

/** Panchang and festivals depend on the place and date only, so people in one city share them. */
export class SharedDays {
  private days = new Map<string, DayPanchang | null>()
  private lists = new Map<string, Festival[]>()
  private kept<T>(map: Map<string, T>, key: string, make: () => T): T {
    if (!map.has(key)) {
      if (map.size > 2000) map.clear()
      map.set(key, make())
    }
    return map.get(key)!
  }
  private id = (p: BirthPlace) => `${p.latitude}|${p.longitude}|${p.timezone}`
  day(date: string, place: BirthPlace) {
    return this.kept(this.days, `${date}|${this.id(place)}`, () => {
      try {
        return computeDay(date, place)
      } catch {
        // Near the poles there are days without a sunrise, so without a Panchang.
        return null
      }
    })
  }
  festivals(from: string, to: string, place: BirthPlace) {
    return this.kept(this.lists, `${from}|${to}|${this.id(place)}`, () => festivalsBetween(from, to, place))
  }
}

const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
export function instant(date: string, clock: string, timezone: string): number {
  const [year, month, day] = date.split("-").map(Number)
  return zonedTimeToUtc({ year, month, day, hour: Number(clock.slice(0, 2)), minute: Number(clock.slice(3)) }, timezone).utc.getTime()
}
export function dateIn(ms: number, timezone: string): string {
  const z = utcToZoned(new Date(ms), timezone)
  return `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`
}

/**
 * When a notice may arrive: not in quiet hours. It then waits for their end, or, if that is too late, comes just
 * before they begin. Null: there is no good moment left.
 */
export function outsideQuiet(due: number, expires: number, s: Pick<NoticeSettings, "quiet" | "quietFrom" | "quietTo">, timezone: string, now: number): number | null {
  const at = Math.max(due, now)
  if (at >= expires) return null
  const [from, to] = [minutesOf(s.quietFrom), minutesOf(s.quietTo)]
  if (!s.quiet || from === to) return at
  const z = utcToZoned(new Date(at), timezone)
  const minute = z.hour * 60 + z.minute
  const quiet = from < to ? minute >= from && minute < to : minute >= from || minute < to
  if (!quiet) return at
  const today = dateIn(at, timezone)
  const ends = instant(minute < to ? today : shiftDate(today, 1), s.quietTo, timezone)
  if (ends < expires) return ends
  const begins = instant(minute >= from ? today : shiftDate(today, -1), s.quietFrom, timezone) - 5 * MINUTE
  return begins >= now ? begins : null
}

const HEADS = {
  today: ["Today: {a}", "Today: {a} and {b}", "Today: {a}, {b} and more"],
  tomorrow: ["Tomorrow: {a}", "Tomorrow: {a} and {b}", "Tomorrow: {a}, {b} and more"],
}
const headed = (day: keyof typeof HEADS, names: string[]): Text => ({ k: HEADS[day][Math.min(names.length, 3) - 1], v: { a: names[0], ...(names[1] && { b: names[1] }) } })

const SLOW: { id: PlanetId; both?: true; text: string; back: string }[] = [
  { id: "Saturn", text: "Saturn enters {sign}", back: "Saturn goes back into {sign}" },
  { id: "Jupiter", text: "Jupiter enters {sign}", back: "Jupiter goes back into {sign}" },
  // The nodes always move backwards; Ketu enters the opposite sign at the same moment.
  { id: "Rahu", both: true, text: "Rahu enters {sign}", back: "Rahu enters {sign}" },
]

export function planNotices(subject: Subject, now: number, shared = new SharedDays()): PlannedNotice[] {
  const { settings: s, birth } = subject
  // Everybody gets the calendar: without a place of their own, that of New Delhi.
  const own = s.place ?? birth?.input.place
  const place = own ?? NEW_DELHI
  const tz = place.timezone
  const on = (c: Category) => !s.off.includes(c)
  const today = dateIn(now, tz)
  const dates = Array.from({ length: HORIZON_DAYS + 1 }, (_, i) => shiftDate(today, i))
  const last = shiftDate(today, HORIZON_DAYS + 1)

  const chart = birth ? computeBirthChart(birth.input, birth.options) : null
  const moon = chart?.planets.find((p) => p.id === "Moon")
  const person: Person | null = moon ? { nakshatra: Math.floor(moon.longitude / NAKSHATRA_SPAN), moonSign: moon.sign } : null

  const wanted: (Omit<PlannedNotice, "due" | "expires" | "title" | "data"> & { due: number; expires: number; t: Text; lines: Line[]; date?: string; withPlace?: boolean })[] = []

  // ------------------------------------------------ calendar
  const festivals = shared.festivals(today, last, place)
  const special = (date: string, tomorrow: boolean) => {
    const names: string[] = []
    const lines: Line[] = []
    const holidays = on("holidays") ? holidaysOn(date) : []
    const here = festivals.filter((x) => x.date === date)
    for (const f of here) {
      if (!on(f.kind === "festival" ? "festivals" : "vrats")) continue
      // The evening before is for the big days, and for an Ekadashi, which people prepare for.
      if (tomorrow && !(f.major || f.kind === "ekadashi")) continue
      // Buddha Purnima is a Purnima, and Diwali an Amavasya: said once.
      if ((f.kind === "purnima" || f.kind === "amavasya") && on("festivals") && here.some((x) => x.kind === "festival" && x.start === f.start)) continue
      if (f.kind !== "vrat" || names.length < 2) names.push(f.name)
      lines.push(
        f.id === "makar-sankranti" ? { n: "sky", k: "{event}: the Sun enters Capricorn {at}", v: { event: f.name, at: { at: f.start } } }
        : f.end ? { n: "sky", k: "{event}: its Tithi runs from {start} to {end}", v: { event: f.name, start: { at: f.start }, end: { at: f.end } } }
        : { n: "sky", k: "{event}: the day after Holika Dahan", v: { event: f.name } },
      )
    }
    for (const h of holidays) {
      if (!names.includes(h.name)) names.push(h.name)
      lines.push({ n: "sky", k: h.moon ? "Public holiday: {holiday}. The date may change with the sighting of the moon." : h.national ? "National holiday: {holiday}" : "Central government holiday: {holiday}", v: { holiday: h.name } })
    }
    return { names, lines }
  }

  for (const date of dates) {
    const dayStart = instant(date, "00:00", tz)
    const morning = instant(date, s.summaryTime, tz)
    const evening = instant(date, "18:00", tz)
    const midnight = instant(shiftDate(date, 1), "00:00", tz)
    const { names, lines } = special(date, false)
    const day = on("panchang") || on("muhurta") || on("rahu") ? shared.day(date, place) : null

    if (s.summary) {
      const all = [...lines]
      if (day && on("panchang")) all.push(...panchangLines(day))
      if (day && on("muhurta")) all.push(...muhurtaLines(day, person))
      if (chart && on("dasha")) all.push(...smallDasha(chart.dashas.vimshottari.periods, dayStart, midnight))
      if (all.length)
        wanted.push({
          key: `day:${date}`, kind: "cal_summary", grp: "summary", href: "/panchang", priority: PRIORITY.normal, date, withPlace: true,
          t: names.length ? headed("today", names) : { k: "Your day: {day}", v: { day: { day: date } } }, lines: all,
          due: morning, expires: Math.max(evening + 2 * 3600_000, morning + 60 * MINUTE),
        })
    } else if (names.length) {
      wanted.push({ key: `day:${date}`, kind: "cal_today", grp: "summary", href: "/panchang", priority: PRIORITY.normal, date, withPlace: true, t: headed("today", names), lines, due: morning, expires: Math.max(evening + 2 * 3600_000, morning + 60 * MINUTE) })
    }

    const next = special(shiftDate(date, 1), true)
    if (next.names.length) wanted.push({ key: `tomorrow:${shiftDate(date, 1)}`, kind: "cal_tomorrow", grp: "tomorrow", href: "/panchang", priority: PRIORITY.low, date: shiftDate(date, 1), withPlace: true, t: headed("tomorrow", next.names), lines: next.lines, due: evening, expires: midnight })

    if (day && on("rahu")) {
      const { start, end } = day.rahuKalam
      wanted.push({
        key: `rahu:${date}`, kind: "cal_rahu", grp: "rahu", href: "/muhurta", priority: PRIORITY.low, date, withPlace: true,
        t: { k: "Rahu Kalam from {start} to {end}", v: { start: { at: start }, end: { at: end } } }, lines: [{ n: "tradition", k: "Tradition avoids beginning something new in this time." }],
        due: Date.parse(start) - 15 * MINUTE, expires: Date.parse(end),
      })
    }

    // ---------------------------------------------- birthday
    if (birth && on("birthday") && birthdayIn(birth.input.date, date.slice(0, 4)) === date && date > birth.input.date)
      wanted.push({
        key: `birthday:${date.slice(0, 4)}`, kind: "own_birthday", grp: null, href: "/dasha/varshphal", priority: PRIORITY.high, date,
        t: { k: "Happy birthday!" }, lines: [{ n: "tradition", k: "Your annual chart (Varshphal) for the year ahead is ready." }], due: morning, expires: midnight,
      })
  }

  // -------------------------------------------------- Dasha
  if (chart && on("dasha")) {
    const mahas = chart.dashas.vimshottari.periods
    const changes = mahas.flatMap((m, i) => (m.sub ?? []).map((a, j) => ({ m, a, big: j === 0 && i > 0 }))).filter(({ a }) => Date.parse(a.start) > Date.parse(chart.meta.utc))
    for (const { m, a, big } of changes) {
      const starts = Date.parse(a.start)
      if (starts < now - 2 * DAY || starts > now + 34 * DAY) continue
      const date = dateIn(starts, tz)
      const id = `${big ? "maha" : "antar"}:${a.start.slice(0, 10)}`
      const v: Record<string, string> = big ? { lord: m.lord } : { lord: m.lord, sub: a.lord }
      const about: Line[] = [
        { n: "tradition", k: big ? "It lasts until {end} and begins with the Antardasha of {sub}." : "It lasts until {end}.", v: big ? { end: { day: dateIn(Date.parse(m.end), tz) }, sub: a.lord } : { end: { day: dateIn(Date.parse(a.end), tz) } } },
        { n: "tradition", k: "Vimshottari Dasha, counted from the Moon at your birth. A birth time that is a few minutes off moves this date by days." },
      ]
      const common = { kind: "own_dasha", grp: "dasha", href: "/dasha/vimshottari", priority: PRIORITY.high, date }
      wanted.push(
        { ...common, key: `dasha:${id}:soon`, t: { k: big ? "Your {lord} Mahadasha begins on {day}" : "Your {lord} – {sub} Antardasha begins on {day}", v: { ...v, day: { day: date } } }, lines: about, due: instant(shiftDate(date, big ? -30 : -7), s.summaryTime, tz), expires: instant(date, "00:00", tz) },
        { ...common, key: `dasha:${id}:day`, t: { k: big ? "Your {lord} Mahadasha begins today" : "Your {lord} – {sub} Antardasha begins today", v }, lines: about, due: instant(date, s.summaryTime, tz), expires: instant(shiftDate(date, 2), "00:00", tz) },
      )
    }
  }

  // -------------------------------------------------- transits
  if (on("transits")) {
    const ayanamsa = birth?.options?.ayanamsa ?? "lahiri"
    for (const p of SLOW) {
      for (const e of findSignIngresses(p.id, new Date(now - DAY), new Date(now + (HORIZON_DAYS + 4) * DAY), ayanamsa)) {
        const at = e.at.getTime()
        const date = dateIn(at, tz)
        const sign = SIGNS[e.sign].name
        const lines: Line[] = [{ n: "sky", k: "{planet} changes sign {at}.", v: { planet: p.id, at: { at: iso(at) } } }]
        if (p.both) lines.push({ n: "sky", k: "Ketu enters {sign} at the same moment.", v: { sign: SIGNS[(e.sign + 6) % 12].name } })
        if (person) {
          const house = ((e.sign - person.moonSign + 12) % 12) + 1
          lines.push({ n: "tradition", k: "Counted from your Moon sign, this is house {house}.", v: { house } })
          if (p.id === "Saturn") lines.push(...sadeSati(house, ((Math.floor(siderealLongitude(new Date(at - DAY), "Saturn", ayanamsa) / 30) - person.moonSign + 12) % 12) + 1))
        }
        wanted.push({
          key: `transit:${p.id}:${date}`, kind: "own_transit", grp: null, href: "/calculations/transits", priority: PRIORITY.normal, date,
          t: { k: e.direct || p.both ? p.text : p.back, v: { sign } }, lines, due: instant(shiftDate(date, -3), s.summaryTime, tz), expires: instant(shiftDate(date, 1), "00:00", tz),
        })
      }
    }
  }

  // At most so many a day, the important ones first. Counted before the past is left out, so planning again agrees.
  const perDay = new Map<string, typeof wanted>()
  for (const w of wanted) {
    const at = outsideQuiet(w.due, w.expires, s, tz, Math.min(w.due, now))
    if (at === null) continue
    const date = dateIn(Math.max(at, instant(today, "00:00", tz)), tz)
    perDay.set(date, [...(perDay.get(date) ?? []), w])
  }
  const until = instant(last, "00:00", tz)
  return [...perDay.values()]
    .flatMap((day) => day.sort((a, b) => b.priority - a.priority || a.due - b.due || (a.key < b.key ? -1 : 1)).slice(0, s.dailyLimit))
    .flatMap(({ t, lines, withPlace, date, ...w }) => {
      const due = outsideQuiet(w.due, w.expires, s, tz, now)
      if (due === null || due >= until) return []
      return [{ ...w, title: plainText(t, tz), data: { t, lines: withPlace && !own ? [...lines, { n: "own" as const, k: "Times are for New Delhi until you choose where you live." }] : lines, tz, ...(withPlace && { place: place.name }), ...(date && { date }) }, due: iso(due), expires: iso(w.expires) }]
    })
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.key < b.key ? -1 : 1))
}

/** Born on 29 February: 28 February in other years. */
export function birthdayIn(born: string, year: string): string {
  const leap = new Date(Date.UTC(Number(year), 1, 29)).getUTCDate() === 29
  return `${year}-${born.slice(5) === "02-29" && !leap ? "02-28" : born.slice(5)}`
}

const LIMBS = {
  tithi: ["Tithi: {paksha} {limb} until {end}", "Tithi: {paksha} {limb} until {end}, then {next}"],
  nakshatra: ["Nakshatra: {limb} until {end}", "Nakshatra: {limb} until {end}, then {next}"],
  yoga: ["Yoga: {limb} until {end}", "Yoga: {limb} until {end}, then {next}"],
  karana: ["Karana: {limb} until {end}", "Karana: {limb} until {end}, then {next}"],
}

/** The five limbs at sunrise, and what follows when one ends while it is still day. */
function panchangLines(d: DayPanchang): Line[] {
  const limb = (id: keyof typeof LIMBS): Line => {
    const [now, next] = d[id]
    const more = next && Date.parse(now.end) < Date.parse(d.sunset)
    return { n: "sky", k: LIMBS[id][more ? 1 : 0], v: { ...(id === "tithi" && { paksha: d.tithi[0].paksha }), limb: now.name, end: { at: now.end }, ...(more && { next: next.name }) } }
  }
  return [{ n: "sky", k: "Sunrise {rise}, sunset {set}", v: { rise: { at: d.sunrise }, set: { at: d.sunset } } }, limb("tithi"), limb("nakshatra"), limb("yoga"), limb("karana")]
}

/** The best hours before the evening, at least half an hour long, and the times tradition avoids. */
function muhurtaLines(d: DayPanchang, person: Person | null): Line[] {
  const latest = Math.min(Date.parse(d.nextSunrise), instant(d.date, "21:00", d.place.timezone))
  const joined: { grade: string; start: number; end: number }[] = []
  for (const w of gradeDay(d, person).filter((x) => x.grade === "best" || x.grade === "good")) {
    const [start, end] = [Date.parse(w.start), Math.min(Date.parse(w.end), latest)]
    const before = joined.at(-1)
    if (before && before.grade === w.grade && start - before.end < MINUTE) before.end = end
    else joined.push({ grade: w.grade, start, end })
  }
  const good = joined
    .filter((w) => w.end - w.start >= 30 * MINUTE)
    .sort((a, b) => (a.grade === b.grade ? a.start - b.start : a.grade === "best" ? -1 : 1))
    .slice(0, 2)
    .sort((a, b) => a.start - b.start)
  return [
    ...good.map((w): Line => ({ n: "tradition", k: person ? "Good hours for you: {start} to {end}" : "Good hours: {start} to {end}", v: { start: { at: iso(w.start) }, end: { at: iso(w.end) } } })),
    ...(d.abhijit ? [{ n: "tradition", k: "Abhijit Muhurta: {start} to {end}", v: { start: { at: d.abhijit.start }, end: { at: d.abhijit.end } } } as Line] : []),
    { n: "tradition", k: "Rahu Kalam, to avoid for new beginnings: {start} to {end}", v: { start: { at: d.rahuKalam.start }, end: { at: d.rahuKalam.end } } },
  ]
}

/** A new Pratyantardasha is small news: a line in the summary. */
function smallDasha(mahas: DashaPeriod[], from: number, to: number): Line[] {
  const running = mahas.flatMap((m) => (m.sub ?? []).map((a) => ({ m, a }))).find(({ a }) => Date.parse(a.start) < to && Date.parse(a.end) > from)
  if (!running) return []
  const begins = vimshottariChildren(running.a).slice(1).find((p) => Date.parse(p.start) >= from && Date.parse(p.start) < to)
  return begins ? [{ n: "tradition", k: "Your {lord} – {sub} – {small} Pratyantardasha begins today.", v: { lord: running.m.lord, sub: running.a.lord, small: begins.lord } }] : []
}

function sadeSati(house: number, before: number): Line[] {
  const inside = (h: number) => h === 12 || h === 1 || h === 2
  if (inside(house) && !inside(before)) return [{ n: "tradition", k: "Your Sade Sati begins." }]
  if (!inside(house) && inside(before)) return [{ n: "tradition", k: "Your Sade Sati ends." }]
  return inside(house) ? [{ n: "tradition", k: "Your Sade Sati moves to its next part." }] : []
}
