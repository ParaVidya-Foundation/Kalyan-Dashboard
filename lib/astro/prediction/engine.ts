/**
 * Deterministic prediction engine: evaluates the rule catalogue on a chart, builds timing
 * windows from Vimshottari antardashas intersected with transit intervals, and scores them
 * with a transparent breakdown. Server-side (transit intervals need the ephemeris).
 *
 * Scoring (editorial, uncalibrated; a score is a sum of rule points, not a probability):
 * - Natal promise: Σ weights of supportive rules that hold − Σ weights of obstructive ones.
 * - Window: for the mahadasha and the antardasha lord separately, each matching period rule
 *   adds ±weight × dignity factor (Phaladeepika 20.30, when the rule asks for it); each transit
 *   rule active over the window adds ±weight. A window needs at least one supportive period
 *   rule: transits alone do not make an event (they only time it).
 */
import { SIGNS, type PlanetId } from "../constants"
import type { AyanamsaId } from "../ayanamsa"
import { findSignIngresses, siderealLongitude, type NodeType } from "../ephemeris"
import { houseFrom } from "../math"
import type { BirthChart } from "../types"
import { ENGINE_VERSION } from "../version"
import { PROFESSION_BY_PLANET, RULES, type Category, type DashaRelationRule, type DashaRule, type Effect, type Rule, type TransitRule } from "./catalogue"
import { DIGNITY_FACTOR, evaluate, resolveRef, significators, transitSigns } from "./evaluate"
import { chartFacts, type ChartFacts } from "./facts"

export interface RuleOutcome {
  ruleId: string
  text: string
  source: string | null
  status: Rule["status"]
  effect: Effect
  weight: number
  holds: boolean
  evidence: string[]
}

export interface NatalAssessment {
  rules: RuleOutcome[]
  supportive: number
  obstructive: number
  /** supportive − obstructive (rule points). */
  net: number
}

export interface ScoreComponent {
  ruleId: string
  effect: Effect
  /** Signed points added to the window. */
  points: number
  detail: string
}

export interface TimingWindow {
  start: string
  end: string
  mahadasha: PlanetId
  antardasha: PlanetId
  /** The antardasha (clipped to the requested range) the window lies in. */
  period?: { start: string; end: string }
  /** How many separate stretches of the antardasha reach this same best score (fast transits repeat). */
  peakStretches?: number
  score: number
  components: ScoreComponent[]
}

export interface CategoryPrediction {
  category: Category
  natal: NatalAssessment
  /** Supportive windows, highest score first (ties: earlier first). */
  windows: TimingWindow[]
  /** Periods matching "change" rules (career: loss or change of position), in time order. */
  changes: TimingWindow[]
  /** Career only: profession indicated by the navamsa lord of the 10th lord (Phaladeepika 5.1–5.8). */
  profession?: { from: "Lagna" | "Moon"; tenthLord: PlanetId; navamsaLord: PlanetId; indication: string }[]
}

export interface PredictionReport {
  engine: string
  from: string
  to: string
  categories: CategoryPrediction[]
  notes: string[]
}

export interface PredictionOptions {
  from: Date
  to: Date
  categories?: Category[]
  /** Maximum supportive windows per category. */
  limit?: number
}

const isWeak = (f: ChartFacts, id: PlanetId) => f.dignity[id] === "debilitated" || f.dignity[id] === "enemy" || f.combust[id]

interface Interval {
  start: number
  end: number
}

/** Intervals in [from, to] when the planet occupies one of the signs. */
function signIntervals(id: PlanetId, signs: number[], from: Date, to: Date, ayanamsa: AyanamsaId, nodeType: NodeType): Interval[] {
  const ingresses = findSignIngresses(id, from, to, ayanamsa, nodeType)
  const out: Interval[] = []
  let sign = Math.floor(siderealLongitude(from, id, ayanamsa, nodeType) / 30)
  let t = from.getTime()
  const push = (end: number) => {
    if (signs.includes(sign) && end > t) {
      const last = out[out.length - 1]
      if (last && last.end === t) last.end = end
      else out.push({ start: t, end })
    }
  }
  for (const e of ingresses) {
    push(e.at.getTime())
    sign = e.sign
    t = e.at.getTime()
  }
  push(to.getTime())
  return out
}

function periodPoints(f: ChartFacts, rule: DashaRule, lord: PlanetId, level: "MD" | "AD" | "MD+AD"): ScoreComponent | null {
  const why = significators(f, rule.significators).get(lord)
  if (!why) return null
  if (rule.lordCondition === "weak" && !isWeak(f, lord)) return null
  if (rule.lordCondition === "strong" && isWeak(f, lord)) return null
  const factor = rule.strengthModifier ? DIGNITY_FACTOR[f.dignity[lord]] : 1
  const sign = rule.effect === "obstructive" ? -1 : 1
  const points = sign * rule.weight * factor
  if (points === 0 && rule.strengthModifier) {
    return { ruleId: rule.id, effect: rule.effect, points: 0, detail: `${level} ${lord} (${why.join(", ")}): ${f.dignity[lord]}, no strength (×0)` }
  }
  return {
    ruleId: rule.id,
    effect: rule.effect,
    points,
    detail: `${level} ${lord} (${why.join(", ")})${rule.strengthModifier ? `, ${f.dignity[lord]} ×${factor}` : ""}`,
  }
}

export function computePredictions(chart: BirthChart, options: PredictionOptions): PredictionReport {
  const f = chartFacts(chart)
  const { from, to } = options
  if (!(to.getTime() > from.getTime())) throw new RangeError("Prediction range: 'to' must be after 'from'.")
  const categories = options.categories ?? (["marriage", "career"] as Category[])
  const limit = options.limit ?? 10
  const { ayanamsa, nodeType } = chart.meta
  const notes: string[] = []

  // Antardashas overlapping the range (Vimshottari, two stored levels).
  const ads: { md: PlanetId; ad: PlanetId; start: number; end: number }[] = []
  for (const md of chart.dashas.vimshottari.periods) {
    for (const ad of md.sub ?? []) {
      const s = Math.max(Date.parse(ad.start), from.getTime())
      const e = Math.min(Date.parse(ad.end), to.getTime())
      if (e > s) ads.push({ md: md.lord as PlanetId, ad: ad.lord as PlanetId, start: s, end: e })
    }
  }

  const out: CategoryPrediction[] = []
  for (const category of categories) {
    const rules = RULES.filter((r) => r.category === category)

    // Natal promise
    const natalRules: RuleOutcome[] = rules
      .filter((r): r is Extract<Rule, { kind: "natal" }> => r.kind === "natal")
      .map((r) => {
        const res = evaluate(f, r.when)
        return { ruleId: r.id, text: r.text, source: r.source, status: r.status, effect: r.effect, weight: r.weight, holds: res.holds, evidence: res.evidence }
      })
    const supportive = natalRules.filter((r) => r.holds && r.effect === "supportive").reduce((s, r) => s + r.weight, 0)
    const obstructive = natalRules.filter((r) => r.holds && r.effect === "obstructive").reduce((s, r) => s + r.weight, 0)

    // Transit intervals per rule (the Moon moves too fast for a multi-year window: skipped).
    const transits: { rule: TransitRule; planet: PlanetId; label: string; signs: number[]; intervals: Interval[] }[] = []
    for (const r of rules.filter((x): x is TransitRule => x.kind === "transit")) {
      const planet = resolveRef(f, r.planet)
      if (planet === "Moon") {
        notes.push(`${r.id}: the transiting planet is the Moon, which changes sign every 2–3 days; not used for windows.`)
        continue
      }
      const { signs, label } = transitSigns(f, r.signs)
      const same = transits.find((t) => t.planet === planet && t.signs.join() === [...signs].sort().join())
      if (same) {
        notes.push(`${r.id} describes the same transit as ${same.rule.id} for this chart (${planet} ${label}); counted once.`)
        continue
      }
      transits.push({ rule: r, planet, label, signs: [...signs].sort(), intervals: signIntervals(planet, signs, from, to, ayanamsa, nodeType) })
    }
    const dashaRules = rules.filter((x): x is DashaRule => x.kind === "dasha")
    const relationRules = rules.filter((x): x is DashaRelationRule => x.kind === "dasha-relation")

    const windows: TimingWindow[] = []
    const changes: TimingWindow[] = []
    for (const p of ads) {
      const periodComponents: ScoreComponent[] = []
      for (const r of dashaRules) {
        // One planet ruling both levels counts once.
        const levels = p.md === p.ad ? ([[p.md, "MD+AD"]] as const) : ([[p.md, "MD"], [p.ad, "AD"]] as const)
        for (const [lord, level] of levels) {
          const c = periodPoints(f, r, lord, level)
          if (c) periodComponents.push(c)
        }
      }
      for (const r of relationRules) {
        const h = houseFrom(f.sign[p.md], f.sign[p.ad])
        if (p.md !== p.ad && r.housesFromMahaLord.includes(h)) {
          periodComponents.push({ ruleId: r.id, effect: r.effect, points: (r.effect === "obstructive" ? -1 : 1) * r.weight, detail: `AD ${p.ad} is ${h} from MD ${p.md}` })
        }
      }
      const changeComps = periodComponents.filter((c) => c.effect === "change")
      if (changeComps.length) {
        changes.push({
          start: new Date(p.start).toISOString(),
          end: new Date(p.end).toISOString(),
          mahadasha: p.md,
          antardasha: p.ad,
          score: changeComps.reduce((s, c) => s + c.points, 0),
          components: changeComps,
        })
      }
      const scored = periodComponents.filter((c) => c.effect !== "change")
      if (!scored.some((c) => c.effect === "supportive" && c.points > 0)) continue

      // Cut the antardasha at every transit boundary inside it; score each piece.
      const cuts = new Set<number>([p.start, p.end])
      for (const t of transits) for (const iv of t.intervals) for (const x of [iv.start, iv.end]) if (x > p.start && x < p.end) cuts.add(x)
      const edges = Array.from(cuts).sort((a, b) => a - b)
      const period = { start: new Date(p.start).toISOString(), end: new Date(p.end).toISOString() }
      const pieces: TimingWindow[] = []
      let prev: TimingWindow | null = null
      for (let i = 0; i + 1 < edges.length; i++) {
        const s = edges[i]
        const e = edges[i + 1]
        const mid = (s + e) / 2
        const comps = [...scored]
        for (const t of transits) {
          if (t.intervals.some((iv) => iv.start <= mid && mid < iv.end)) {
            comps.push({ ruleId: t.rule.id, effect: t.rule.effect, points: (t.rule.effect === "obstructive" ? -1 : 1) * t.rule.weight, detail: `${t.planet} ${t.label}` })
          }
        }
        const score = Math.round(comps.reduce((sum, c) => sum + c.points, 0) * 100) / 100
        const key = comps.map((c) => c.ruleId + c.detail).join("|")
        if (prev && prev.end === new Date(s).toISOString() && prev.components.map((c) => c.ruleId + c.detail).join("|") === key) {
          prev.end = new Date(e).toISOString()
          continue
        }
        prev = { start: new Date(s).toISOString(), end: new Date(e).toISOString(), mahadasha: p.md, antardasha: p.ad, period, score, components: comps }
        pieces.push(prev)
      }
      // One window per antardasha: its best-scoring stretch (the earliest, if several tie).
      const best = pieces.reduce((a, b) => (b.score > a.score ? b : a))
      windows.push({ ...best, peakStretches: pieces.filter((x) => x.score === best.score).length })
    }
    windows.sort((a, b) => b.score - a.score || Date.parse(a.start) - Date.parse(b.start))

    const prediction: CategoryPrediction = {
      category,
      natal: { rules: natalRules, supportive, obstructive, net: supportive - obstructive },
      windows: windows.filter((w) => w.score > 0).slice(0, limit),
      changes,
    }
    if (category === "career") {
      prediction.profession = (
        [
          ["Lagna", f.ascSign],
          ["Moon", f.moonSign],
        ] as const
      ).map(([ref, base]) => {
        const tenthLord = SIGNS[(base + 9) % 12].lord
        const navamsaLord = SIGNS[f.navamsa[tenthLord]].lord
        return { from: ref, tenthLord, navamsaLord, indication: PROFESSION_BY_PLANET[navamsaLord] ?? "" }
      })
    }
    out.push(prediction)
  }

  return { engine: ENGINE_VERSION, from: from.toISOString(), to: to.toISOString(), categories: out, notes: Array.from(new Set(notes)) }
}
