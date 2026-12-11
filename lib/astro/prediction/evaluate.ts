/**
 * Interpreter for the rule catalogue: natal conditions, period significators and transit
 * sign sets, each with the evidence that decided it. No scoring here.
 */
import { PLANET_IDS, SIGNS, type PlanetId } from "../constants"
import { houseFrom } from "../math"
import type { Condition, PlanetRef, PlanetSet, Significator, TransitSigns } from "./catalogue"
import { aspecters, lordOf, occupants, yogakarakas, type ChartFacts } from "./facts"

export interface ConditionResult {
  holds: boolean
  evidence: string[]
}

export const resolveRef = (f: ChartFacts, r: PlanetRef): PlanetId => ("planet" in r ? r.planet : lordOf(f, r.lordOf))
const refLabel = (f: ChartFacts, r: PlanetRef) => ("planet" in r ? r.planet : `${lordOf(f, r.lordOf)} (lord of ${r.lordOf})`)

function members(f: ChartFacts, s: PlanetSet): PlanetId[] {
  if (s === "benefic") return PLANET_IDS.filter((id) => f.benefic[id])
  if (s === "malefic") return PLANET_IDS.filter((id) => !f.benefic[id])
  if ("anyOf" in s) return Array.from(new Set(s.anyOf.map((r) => resolveRef(f, r))))
  return [resolveRef(f, s)]
}
const setLabel = (s: PlanetSet) => (typeof s === "string" ? `${s}s` : "anyOf" in s ? "the named planets" : "the planet")

const unique = (xs: string[]) => Array.from(new Set(xs))

export function evaluate(f: ChartFacts, c: Condition): ConditionResult {
  if ("all" in c) {
    const rs = c.all.map((x) => evaluate(f, x))
    return { holds: rs.every((r) => r.holds), evidence: unique(rs.flatMap((r) => r.evidence)) }
  }
  if ("any" in c) {
    const rs = c.any.map((x) => evaluate(f, x))
    const hit = rs.filter((r) => r.holds)
    return { holds: hit.length > 0, evidence: unique((hit.length ? hit : rs).flatMap((r) => r.evidence)) }
  }
  if ("not" in c) {
    const r = evaluate(f, c.not)
    return { holds: !r.holds, evidence: r.evidence.map((e) => (r.holds ? `but ${e}` : `not: ${e}`)) }
  }
  if ("occupies" in c) {
    const { who, house, exceptLordsOf = [] } = c.occupies
    const excluded = new Set(exceptLordsOf.map((h) => lordOf(f, h)))
    const hits = occupants(f, house).filter((id) => members(f, who).includes(id) && !excluded.has(id))
    return { holds: hits.length > 0, evidence: [hits.length ? `${hits.join(", ")} in house ${house}` : `no ${setLabel(who)} in house ${house}`] }
  }
  if ("aspects" in c) {
    const hits = aspecters(f, c.aspects.house).filter((id) => members(f, c.aspects.who).includes(id))
    return { holds: hits.length > 0, evidence: [hits.length ? `${hits.join(", ")} aspect house ${c.aspects.house}` : `no ${setLabel(c.aspects.who)} aspect house ${c.aspects.house}`] }
  }
  if ("placedIn" in c) {
    const id = resolveRef(f, c.placedIn.who)
    return { holds: c.placedIn.houses.includes(f.house[id]), evidence: [`${refLabel(f, c.placedIn.who)} in house ${f.house[id]}`] }
  }
  if ("dignity" in c) {
    const id = resolveRef(f, c.dignity.who)
    return { holds: c.dignity.in.includes(f.dignity[id]), evidence: [`${refLabel(f, c.dignity.who)} ${f.dignity[id]} in ${SIGNS[f.sign[id]].name}`] }
  }
  if ("combust" in c) {
    const id = resolveRef(f, c.combust)
    return { holds: f.combust[id], evidence: [`${refLabel(f, c.combust)} ${f.combust[id] ? "combust" : "not combust"}`] }
  }
  if ("relative" in c) {
    const from = resolveRef(f, c.relative.from)
    const hits = members(f, c.relative.who).filter((id) => id !== from && c.relative.houses.includes(houseFrom(f.sign[from], f.sign[id])))
    return {
      holds: hits.length > 0,
      evidence: [hits.length ? `${hits.map((id) => `${id} ${houseFrom(f.sign[from], f.sign[id])} from ${from}`).join(", ")}` : `no ${setLabel(c.relative.who)} in houses ${c.relative.houses.join(", ")} from ${from}`],
    }
  }
  // hemmed
  const target = resolveRef(f, c.hemmed.target)
  const want = (id: PlanetId) => (c.hemmed.by === "benefic" ? f.benefic[id] : !f.benefic[id])
  const side = (h: number) => PLANET_IDS.filter((id) => id !== target && want(id) && houseFrom(f.sign[target], f.sign[id]) === h)
  const s2 = side(2)
  const s12 = side(12)
  return {
    holds: s2.length > 0 && s12.length > 0,
    evidence: [`${c.hemmed.by}s 2nd from ${target}: ${s2.join(", ") || "none"}; 12th: ${s12.join(", ") || "none"}`],
  }
}

/** Planets a period rule refers to, each with why. */
export function significators(f: ChartFacts, list: readonly Significator[]): Map<PlanetId, string[]> {
  const out = new Map<PlanetId, string[]>()
  const add = (id: PlanetId, why: string) => out.set(id, [...(out.get(id) ?? []), why])
  for (const s of list) {
    if ("lordOf" in s) add(lordOf(f, s.lordOf), `lord of ${s.lordOf}`)
    else if ("occupantsOf" in s) occupants(f, s.occupantsOf).forEach((id) => add(id, `in house ${s.occupantsOf}`))
    else if ("aspectersOf" in s) aspecters(f, s.aspectersOf).forEach((id) => add(id, `aspects house ${s.aspectersOf}`))
    else if ("planet" in s) add(s.planet, s.planet)
    else if ("dispositorOf" in s) {
      const p = resolveRef(f, s.dispositorOf)
      const sign = s.varga === "D9" ? f.navamsa[p] : f.sign[p]
      add(SIGNS[sign].lord, `lord of the ${s.varga === "D9" ? "navamsa" : "sign"} of ${refLabel(f, s.dispositorOf)}`)
    } else if ("yogakaraka" in s) yogakarakas(f).forEach((id) => add(id, "yogakaraka"))
    else PLANET_IDS.filter((id) => s.inHouses.includes(f.house[id])).forEach((id) => add(id, `in house ${f.house[id]}`))
  }
  return out
}

/** Signs (0–11) that satisfy a transit rule, with a description. */
export function transitSigns(f: ChartFacts, s: TransitSigns): { signs: number[]; label: string } {
  if ("fromMoon" in s) return { signs: s.fromMoon.map((h) => (f.moonSign + h - 1) % 12), label: `houses ${s.fromMoon.join(", ")} from the Moon` }
  const p = resolveRef(f, s.trineTo)
  const base = s.varga === "D9" ? f.navamsa[p] : f.sign[p]
  return {
    signs: [0, 4, 8].map((k) => (base + k) % 12),
    label: `trine to ${SIGNS[base].name} (${s.varga === "D9" ? "navamsa" : "sign"} of ${refLabel(f, s.trineTo)})`,
  }
}

/** Dignity factor of Phaladeepika 20.30: exalted 1, moolatrikona 3/4, own 1/2, friend 1/4, enemy or debilitated 0. */
export const DIGNITY_FACTOR = { exalted: 1, moolatrikona: 0.75, own: 0.5, friend: 0.25, neutral: 0.25, enemy: 0, debilitated: 0 } as const
