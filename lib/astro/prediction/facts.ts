/**
 * Traditional facts derived from a computed chart, for the prediction rules. Pure: no scoring
 * and no presentation here. Houses are whole signs from the Lagna; aspects are the full graha
 * drishti of Phaladeepika 2.23; benefics follow Phaladeepika 2.27 (see yogas.ts).
 */
import { PLANET_IDS, SIGNS, type PlanetId } from "../constants"
import { houseFrom } from "../math"
import type { BirthChart, Dignity } from "../types"
import { beneficMap, fullAspect } from "../yogas"

export interface ChartFacts {
  ascSign: number
  moonSign: number
  sign: Record<PlanetId, number>
  navamsa: Record<PlanetId, number>
  /** House from the Lagna (1–12). */
  house: Record<PlanetId, number>
  dignity: Record<PlanetId, Dignity>
  combust: Record<PlanetId, boolean>
  benefic: Record<PlanetId, boolean>
  /** Shadbala in rupas (seven planets), when the chart has strength. */
  rupas: Partial<Record<PlanetId, number>>
}

export function chartFacts(chart: Pick<BirthChart, "ascendant" | "planets" | "vargas" | "strength">): ChartFacts {
  const by = Object.fromEntries(chart.planets.map((p) => [p.id, p])) as Record<PlanetId, BirthChart["planets"][number]>
  const pick = <T>(f: (id: PlanetId) => T) => Object.fromEntries(PLANET_IDS.map((id) => [id, f(id)])) as Record<PlanetId, T>
  const ascSign = chart.ascendant.sign
  const rupas: Partial<Record<PlanetId, number>> = {}
  if (chart.strength) for (const [id, s] of Object.entries(chart.strength.shadbala.planets)) rupas[id as PlanetId] = s.rupas
  return {
    ascSign,
    moonSign: by.Moon.sign,
    sign: pick((id) => by[id].sign),
    navamsa: pick((id) => chart.vargas.D9.planets[id]),
    house: pick((id) => houseFrom(ascSign, by[id].sign)),
    dignity: pick((id) => by[id].dignity),
    combust: pick((id) => by[id].combust),
    benefic: beneficMap(chart.planets),
    rupas,
  }
}

/** Lord of a house counted from the Lagna. */
export const lordOf = (f: ChartFacts, house: number): PlanetId => SIGNS[(f.ascSign + house - 1) % 12].lord
/** Sign of a house counted from the Lagna. */
export const signOfHouse = (f: ChartFacts, house: number) => (f.ascSign + house - 1) % 12
/** Planets in a house. */
export const occupants = (f: ChartFacts, house: number) => PLANET_IDS.filter((id) => f.house[id] === house)
/** Planets casting a full aspect on a house (Rahu and Ketu cast none). */
export const aspecters = (f: ChartFacts, house: number) => PLANET_IDS.filter((id) => fullAspect(id, f.sign[id], signOfHouse(f, house)))
/** Planets associated with a house: occupying it or aspecting it. */
export const associated = (f: ChartFacts, house: number) => Array.from(new Set([...occupants(f, house), ...aspecters(f, house)]))
/** Lords of kendras that also own a trikona (or are related to a trikona lord), Phaladeepika 20.45–48: here only one planet ruling both, not the Lagna. */
export function yogakarakas(f: ChartFacts): PlanetId[] {
  const out = new Set<PlanetId>()
  for (const k of [4, 7, 10]) for (const t of [5, 9]) if (lordOf(f, k) === lordOf(f, t)) out.add(lordOf(f, k))
  return Array.from(out)
}
