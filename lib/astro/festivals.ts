/**
 * Hindu festivals, vrats and lunar days at a place, worked out from the Sun and Moon.
 *
 * What is astronomy: when a tithi begins and ends, the lunar month, sunrise, sunset and Sankranti.
 * What is tradition: which day a festival is kept when its tithi touches two days. The rules below follow the
 * common (Smarta, North Indian) almanac rules and were checked against every date Drik Panchang prints for New Delhi
 * in 2026 and 2027 (__tests__/festivals.test.ts). Regions, temples and families may keep another day.
 */
import { shiftDate } from "../calendar"
import { findPanchangTime, findSignIngresses, moonEvents, panchangValue, siderealLongitude, sunEvents } from "./ephemeris"
import { parseIsoDate, utcToZoned, zonedTimeToUtc } from "./time"
import type { BirthPlace } from "./types"

export type FestivalKind = "festival" | "ekadashi" | "purnima" | "amavasya" | "vrat"
export interface Festival {
  id: string
  name: string
  kind: FestivalKind
  /** Civil date at the place. */
  date: string
  /** When its tithi (or the Sankranti) begins and ends. */
  start: string
  end: string | null
  /** Widely celebrated: worth telling the evening before. */
  major: boolean
}

/** Amanta lunar months: 0 = Chaitra. */
const LUNAR_MONTHS = ["chaitra", "vaishakha", "jyeshtha", "ashadha", "shravana", "bhadrapada", "ashwina", "kartika", "margashirsha", "pausha", "magha", "phalguna"] as const

type Tithi = { month: number; adhika: boolean; index: number; start: number; end: number }
type Day = { date: string; rise: number; set: number; next: number }
/** The part of the day in which the tithi has to run. */
type Rule = "sunrise" | "morning" | "forenoon" | "noon" | "afternoon" | "dusk" | "night" | "janmashtami" | "ekadashi" | "dawn" | "moonrise" | "holika"
/** id, name, amanta month, tithi 0–29 from the new moon, rule, widely celebrated. */
type Entry = [id: string, name: string, month: number, tithi: number, rule: Rule, major?: boolean]

const FESTIVALS: Entry[] = [
  ["new-year", "Ugadi, Gudi Padwa and Chaitra Navratri", 0, 0, "sunrise", true],
  ["rama-navami", "Rama Navami", 0, 8, "noon", true],
  ["hanuman-jayanti", "Hanuman Jayanti", 0, 14, "sunrise", true],
  ["akshaya-tritiya", "Akshaya Tritiya", 1, 2, "forenoon", true],
  ["buddha-purnima", "Buddha Purnima", 1, 14, "sunrise", true],
  ["vat-savitri", "Vat Savitri Vrat", 1, 29, "sunrise"],
  ["ganga-dussehra", "Ganga Dussehra", 2, 9, "sunrise"],
  ["rath-yatra", "Jagannath Rath Yatra", 3, 1, "sunrise", true],
  ["guru-purnima", "Guru Purnima", 3, 14, "sunrise", true],
  ["hariyali-teej", "Hariyali Teej", 4, 2, "sunrise"],
  ["nag-panchami", "Nag Panchami", 4, 4, "sunrise"],
  ["raksha-bandhan", "Raksha Bandhan", 4, 14, "morning", true],
  ["janmashtami", "Krishna Janmashtami", 4, 22, "janmashtami", true],
  ["hartalika-teej", "Hartalika Teej", 5, 2, "sunrise"],
  ["ganesh-chaturthi", "Ganesh Chaturthi", 5, 3, "noon", true],
  ["anant-chaturdashi", "Anant Chaturdashi", 5, 13, "sunrise"],
  ["navratri", "Sharad Navratri begins", 6, 0, "sunrise", true],
  ["durga-ashtami", "Durga Ashtami", 6, 7, "sunrise", true],
  ["maha-navami", "Maha Navami", 6, 8, "afternoon", true],
  ["dussehra", "Dussehra", 6, 9, "afternoon", true],
  ["sharad-purnima", "Sharad Purnima", 6, 14, "night"],
  ["karwa-chauth", "Karwa Chauth", 6, 18, "moonrise", true],
  ["ahoi-ashtami", "Ahoi Ashtami", 6, 22, "dusk"],
  ["dhanteras", "Dhanteras", 6, 27, "dusk", true],
  ["narak-chaturdashi", "Narak Chaturdashi", 6, 28, "dawn"],
  ["diwali", "Diwali", 6, 29, "dusk", true],
  ["govardhan-puja", "Govardhan Puja", 7, 0, "sunrise", true],
  ["bhai-dooj", "Bhai Dooj", 7, 1, "afternoon", true],
  ["chhath", "Chhath Puja", 7, 5, "sunrise", true],
  ["kartika-purnima", "Kartika Purnima and Guru Nanak Jayanti", 7, 14, "sunrise", true],
  ["vasant-panchami", "Vasant Panchami", 10, 4, "forenoon", true],
  ["maha-shivaratri", "Maha Shivaratri", 10, 28, "night", true],
  ["holika-dahan", "Holika Dahan", 11, 14, "holika", true],
]
const EKADASHI_BRIGHT = ["Kamada", "Mohini", "Nirjala", "Devshayani", "Shravana Putrada", "Parsva", "Papankusha", "Devutthana", "Mokshada", "Pausha Putrada", "Jaya", "Amalaki"]
const EKADASHI_DARK = ["Varuthini", "Apara", "Yogini", "Kamika", "Aja", "Indira", "Rama", "Utpanna", "Saphala", "Shattila", "Vijaya", "Papamochani"]

const DAY = 86_400_000
const MUHURTA = 1 / 15
const iso = (ms: number) => new Date(ms).toISOString()

/** The new moon at or before `ms`. */
function newMoon(ms: number): number {
  const age = panchangValue("elongation", new Date(ms))
  const at = findPanchangTime("elongation", 0, new Date(ms - (age / 12.19) * DAY)).getTime()
  // Within a minute of a new moon Newton may land on the next one.
  return at > ms + 60_000 ? newMoon(ms - 3 * DAY) : at
}
const sunSign = (ms: number) => Math.floor(siderealLongitude(new Date(ms), "Sun") / 30)

/** The tithis of the lunar months that touch [from, to]. The month is named after the sign the Sun enters in it; a month without one is adhika. */
function tithis(from: number, to: number): Tithi[] {
  const out: Tithi[] = []
  let start = newMoon(from)
  while (start < to) {
    const next = newMoon(start + 31 * DAY)
    const sign = sunSign(start)
    const month = (sign + 1) % 12
    const adhika = sunSign(next) === sign
    let at = start
    for (let index = 0; index < 30; index++) {
      const end = index === 29 ? next : findPanchangTime("elongation", (index + 1) * 12, new Date(at + 0.985 * DAY)).getTime()
      out.push({ month, adhika, index, start: at, end })
      at = end
    }
    start = next
  }
  return out
}

function dayAt(date: string, place: BirthPlace): Day | null {
  const noon = zonedTimeToUtc({ ...parseIsoDate(date)!, hour: 12, minute: 0 }, place.timezone).utc
  const sun = sunEvents(noon, place.latitude, place.longitude)
  const [rise, set, next] = [sun.sunrise, sun.sunset, sun.nextSunrise].map((d) => d?.getTime() ?? NaN)
  // NaN fails every comparison: near the poles some days have no sunrise.
  return rise < set && set < next && next - rise < 1.25 * DAY ? { date, rise, set, next } : null
}

const holds = (t: Tithi, ms: number) => t.start <= ms && ms < t.end
const share = (t: Tithi, a: number, b: number) => Math.max(0, Math.min(t.end, b) - Math.max(t.start, a))

/** The day a tithi is kept. `days` are the days it touches, in order. */
function keep(t: Tithi, rule: Rule, days: Day[], place: BirthPlace, after?: Tithi): Day {
  const [first] = days
  const began = days.find((d) => t.start < d.next) ?? first
  const atSunrise = days.filter((d) => holds(t, d.rise))
  /** The day on which the tithi fills most of a part of the day; the earlier one when equal. */
  const most = (part: (d: Day) => [number, number]) => {
    const best = days.map((d) => ({ d, on: share(t, ...part(d)) })).sort((a, b) => b.on - a.on || a.d.rise - b.d.rise)[0]
    return best.on > 0 ? best.d : (atSunrise[0] ?? began)
  }
  const light = (d: Day, a: number, b: number): [number, number] => [d.rise + (d.set - d.rise) * a, d.rise + (d.set - d.rise) * b]
  const dark = (d: Day, a: number, b: number): [number, number] => [d.set + (d.next - d.set) * a, d.set + (d.next - d.set) * b]
  switch (rule) {
    case "sunrise":
      return atSunrise[0] ?? began
    case "morning": {
      // It has to last three muhurtas after sunrise; otherwise the day before.
      const d = atSunrise[0]
      return d && t.end >= light(d, 0, 3 * MUHURTA)[1] ? d : began
    }
    case "forenoon": {
      const touched = days.filter((d) => share(t, ...light(d, 0, 0.5)) > 0)
      const last = touched[1]
      return last && t.end >= light(last, 0, 3 * MUHURTA)[1] ? last : (touched[0] ?? began)
    }
    case "noon":
      return most((d) => light(d, 0.4, 0.6))
    case "afternoon":
      return most((d) => light(d, 0.6, 0.8))
    case "dusk": {
      // On both evenings: the later one, if the tithi lasts at least a ghati (24 minutes) beyond sunset there.
      const evenings = days.filter((d) => share(t, ...dark(d, 0, 0.2)) >= 24 * 60_000)
      return evenings.at(-1) ?? atSunrise[0] ?? began
    }
    case "night":
      return most((d) => dark(d, 7 / 15, 8 / 15))
    case "janmashtami": {
      // Midnight decides, unless only the next day joins the tithi with the Moon in Rohini.
      const day = most((d) => dark(d, 7 / 15, 8 / 15))
      const next = days[days.indexOf(day) + 1]
      const rohini = (ms: number) => Math.floor(panchangValue("moon", new Date(ms)) / (360 / 27)) === 3
      return next && next.rise < t.end && !rohini((day.set + day.next) / 2) && (rohini(next.rise) || rohini(t.end)) ? next : day
    }
    case "ekadashi": {
      // The last sunrise in the tithi. When the Dwadashi after it is over before the next sunrise, there would be no
      // time to end the fast, so it is kept the day before.
      const day = atSunrise.at(-1) ?? began
      return atSunrise.length === 1 && after && after.end < day.next ? (days[days.indexOf(day) - 1] ?? day) : day
    }
    case "dawn": {
      // About an hour before sunrise, counted to the day that follows.
      const d = days.find((x) => holds(t, x.rise - 0.05 * DAY))
      return d ?? atSunrise[0] ?? began
    }
    case "moonrise": {
      const d = days.find((x) => {
        const up = moonEvents(new Date(x.set - 0.1 * DAY), new Date(x.next), place.latitude, place.longitude).moonrise
        return up && holds(t, up.getTime())
      })
      return d ?? days.find((x) => holds(t, x.set)) ?? atSunrise[0] ?? began
    }
    case "holika": {
      // The evening of the full moon. While Bhadra (the first half of the tithi) lasts beyond midnight, the next
      // evening instead, if the full moon tithi lasted three and a half of that day's four quarters.
      const evening = days.find((d) => share(t, ...dark(d, 0, 0.2)) > 0) ?? began
      const after = days[days.indexOf(evening) + 1]
      const late = (t.start + t.end) / 2 > dark(evening, 0.5, 1)[0]
      return late && after && t.end >= light(after, 0, 0.875)[1] ? after : evening
    }
  }
}

/** Festivals, vrats, Ekadashi, Purnima and Amavasya from one date to another (both included), in order. */
export function festivalsBetween(from: string, to: string, place: BirthPlace): Festival[] {
  const cache = new Map<string, Day | null>()
  const dayOf = (date: string) => {
    if (!cache.has(date)) cache.set(date, dayAt(date, place))
    return cache.get(date)!
  }
  const dateAt = (ms: number) => {
    const z = utcToZoned(new Date(ms), place.timezone)
    return `${z.year}-${String(z.month).padStart(2, "0")}-${String(z.day).padStart(2, "0")}`
  }
  const out: Festival[] = []
  const add = (id: string, name: string, kind: FestivalKind, date: string, start: number, end: number | null, major = false) => {
    if (date >= from && date <= to) out.push({ id, name, kind, date, start: iso(start), end: end === null ? null : iso(end), major })
  }
  const first = Date.parse(`${shiftDate(from, -3)}T00:00:00Z`)
  const last = Date.parse(`${shiftDate(to, 3)}T00:00:00Z`)
  const list = tithis(first, last)
  for (const [i, t] of list.entries()) {
    if (t.end < first || t.start > last) continue
    const days = [-1, 0, 1, 2].map((n) => dayOf(shiftDate(dateAt(t.start), n))).filter((d): d is Day => !!d && d.next > t.start - 0.1 * DAY && d.rise < t.end + 0.1 * DAY)
    if (!days.length) continue
    const put = (id: string, name: string, kind: FestivalKind, rule: Rule, major?: boolean) => {
      const day = keep(t, rule, days, place, list[i + 1])
      add(id, name, kind, day.date, t.start, t.end, major)
      return day
    }
    const month = t.adhika ? `${LUNAR_MONTHS[t.month]}-adhika` : LUNAR_MONTHS[t.month]
    for (const [id, name, m, index, rule, major] of FESTIVALS) {
      // Festivals wait for the true month; Ganga Dussehra is kept in the added one.
      if (m !== t.month || index !== t.index || (id !== "ganga-dussehra" && t.adhika)) continue
      const day = put(id, name, "festival", rule, major)
      if (id === "holika-dahan") add("holi", "Holi", "festival", shiftDate(day.date, 1), t.end, null, true)
    }
    if (t.index === 10 || t.index === 25) {
      const name = t.adhika ? (t.index === 10 ? "Padmini" : "Parama") : (t.index === 10 ? EKADASHI_BRIGHT : EKADASHI_DARK)[t.month]
      put(`ekadashi-${month}-${t.index}`, `${name} Ekadashi`, "ekadashi", "ekadashi")
    }
    if (t.index === 14) put(`purnima-${month}`, "Purnima", "purnima", "sunrise")
    if (t.index === 29) put(`amavasya-${month}`, "Amavasya", "amavasya", "sunrise")
    if (t.index === 12 || t.index === 27) put(`pradosh-${month}-${t.index}`, "Pradosh Vrat", "vrat", "dusk")
    if (t.index === 18) put(`sankashti-${month}`, "Sankashti Chaturthi", "vrat", "moonrise")
  }
  for (const s of findSignIngresses("Sun", new Date(first), new Date(last), "lahiri")) {
    if (s.sign !== 9) continue
    const at = s.at.getTime()
    const date = dateAt(at)
    const day = dayOf(date)
    // After sunset the holy time falls on the next day.
    add("makar-sankranti", "Makar Sankranti and Pongal", "festival", day && at > day.set ? shiftDate(date, 1) : date, at, null, true)
  }
  // An added Ganga Dussehra month gives the festival twice; the first counts.
  const seen = new Set<string>()
  return out
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((f) => f.id !== "ganga-dussehra" || (!seen.has(f.date.slice(0, 4)) && seen.add(f.date.slice(0, 4))))
}
