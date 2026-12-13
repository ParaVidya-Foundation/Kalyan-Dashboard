/**
 * Grades the hours of a day from its Panchang. The ingredients are traditional; combining them into
 * four grades is Kalyan's own rule, not a classical score, and every page that shows it must say so.
 *
 * - Avoid: Rahu Kalam, Yamaganda, Dur Muhurtam, Vishti karana or a Panchaka dosha is running.
 * - Good: none of those, and a good Choghadiya (Amrit, Shubh, Labh or Char).
 * - Best: good, and Abhijit or the Amrit Choghadiya is running.
 * - Mixed: everything else.
 * For a person, Good and Best also need a favourable Tarabala and Chandrabala; otherwise they are Mixed.
 *
 * Pure arithmetic, no ephemeris: safe to import in client code.
 */
import type { Choghadiya, DayPanchang, Span } from "./day"
import { chandrabala, tarabala } from "./traditional"

export type Grade = "best" | "good" | "mixed" | "avoid"
/** Birth star (0–26) and Moon sign (0–11). */
export type Person = { nakshatra: number; moonSign: number }
export type Reason = Span & { good: boolean }
export interface MuhurtaWindow {
  grade: Grade
  start: string
  end: string
  /** What is running in the window, clipped to it. */
  reasons: Reason[]
}

export const GOOD_CHOGHADIYA: readonly Choghadiya[] = ["Amrit", "Shubh", "Labh", "Char"]
const VISHTI = "Vishti"

export function gradeDay(day: DayPanchang, person?: Person | null): MuhurtaWindow[] {
  const from = Date.parse(day.sunrise)
  const to = Date.parse(day.nextSunrise)
  type Item = { name: string; start: number; end: number; effect: "avoid" | "good" | "lift" | "bad" }
  const item = (s: Span, effect: Item["effect"], name = s.name): Item => ({ name, start: Math.max(from, Date.parse(s.start)), end: Math.min(to, Date.parse(s.end)), effect })

  const items: Item[] = [
    ...[day.rahuKalam, day.yamaganda, ...day.durMuhurtam].map((s) => item(s, "avoid")),
    ...day.karana.filter((k) => k.name === VISHTI).map((k) => item(k, "avoid", "Vishti karana (Bhadra)")),
    ...day.panchaka.filter((p) => p.kind).map((p) => item(p, "avoid")),
    ...day.choghadiya.map((c) => item(c, c.name === "Amrit" ? "lift" : GOOD_CHOGHADIYA.includes(c.name) ? "good" : "bad", `${c.name} Choghadiya`)),
    ...(day.abhijit ? [item(day.abhijit, "lift")] : []),
    ...(person
      ? [
          ...day.nakshatra.map((n) => {
            const t = tarabala(person.nakshatra, n.index)
            return item(n, t.favourable ? "good" : "bad", `${t.name} tara`)
          }),
          ...day.moonSign.map((s) => {
            const c = chandrabala(person.moonSign, s.index)
            return item(s, c.favourable ? "good" : "bad", `Moon in house ${c.house} from yours`)
          }),
        ]
      : []),
  ]

  const edges = [...new Set([from, to, ...items.flatMap((i) => [i.start, i.end])])].filter((t) => t >= from && t <= to).sort((a, b) => a - b)
  const windows: { grade: Grade; start: number; end: number }[] = []
  for (let i = 0; i + 1 < edges.length; i++) {
    const on = items.filter((x) => x.start <= edges[i] && x.end >= edges[i + 1])
    const has = (effect: Item["effect"]) => on.some((x) => x.effect === effect)
    const grade: Grade = has("avoid") ? "avoid" : has("bad") ? "mixed" : has("lift") ? "best" : "good"
    const last = windows.at(-1)
    if (last?.grade === grade) last.end = edges[i + 1]
    else windows.push({ grade, start: edges[i], end: edges[i + 1] })
  }
  const iso = (ms: number) => new Date(ms).toISOString()
  return windows.map((w) => ({
    grade: w.grade,
    start: iso(w.start),
    end: iso(w.end),
    reasons: items
      .filter((x) => x.start < w.end && x.end > w.start && (w.grade !== "avoid" || x.effect === "avoid"))
      .map((x) => ({ name: x.name, good: x.effect === "good" || x.effect === "lift", start: iso(Math.max(x.start, w.start)), end: iso(Math.min(x.end, w.end)) })),
  }))
}
