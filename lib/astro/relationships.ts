/**
 * Planetary relationships (BPHS, chapter on natural and temporary relationships).
 *
 * - Naisargika (natural): fixed table, `NATURAL_RELATIONS` in constants.ts.
 * - Tatkalika (temporary): from the chart. A planet placed in the 2nd, 3rd, 4th, 10th,
 *   11th or 12th sign counted from another is that planet's temporary friend; in any
 *   other position (1st, 5th–9th) a temporary enemy. Counted by sign.
 * - Panchadha (five-fold, compound): natural + temporary:
 *     friend  + friend → great friend      friend  + enemy → neutral
 *     neutral + friend → friend            neutral + enemy → enemy
 *     enemy   + friend → neutral           enemy   + enemy → great enemy
 *
 * Used by Saptavargaja Bala and other strength calculations. Only the seven planets
 * have classical relationships; Rahu and Ketu are not covered here.
 * Client-safe: depends only on constants and math.
 */
import { NATURAL_RELATIONS, SEVEN_PLANETS, type Relation, type SevenPlanet } from "./constants"
import { houseFrom } from "./math"

export type TemporaryRelation = "friend" | "enemy"
export type CompoundRelation = "great-friend" | "friend" | "neutral" | "enemy" | "great-enemy"

/** Houses (counted by sign from the first planet) that make the second a temporary friend. */
export const TEMPORARY_FRIEND_HOUSES: readonly number[] = [2, 3, 4, 10, 11, 12]

/** Temporary relationship of `to` as seen from `from`, by their signs (0 = Aries). */
export function temporaryRelation(fromSign: number, toSign: number): TemporaryRelation {
  return TEMPORARY_FRIEND_HOUSES.includes(houseFrom(fromSign, toSign)) ? "friend" : "enemy"
}

const COMPOUND: Record<Relation, Record<TemporaryRelation, CompoundRelation>> = {
  friend: { friend: "great-friend", enemy: "neutral" },
  neutral: { friend: "friend", enemy: "enemy" },
  enemy: { friend: "neutral", enemy: "great-enemy" },
}

/** Combine a natural and a temporary relationship. */
export function compoundRelation(natural: Relation, temporary: TemporaryRelation): CompoundRelation {
  return COMPOUND[natural][temporary]
}

export interface RelationshipTables {
  temporary: Record<SevenPlanet, Partial<Record<SevenPlanet, TemporaryRelation>>>
  compound: Record<SevenPlanet, Partial<Record<SevenPlanet, CompoundRelation>>>
}

/**
 * Temporary and compound relationships between every ordered pair of the seven planets
 * (`table[a][b]` = how a regards b). A planet has no relationship with itself.
 */
export function relationshipTables(signs: Record<SevenPlanet, number>): RelationshipTables {
  const temporary = {} as RelationshipTables["temporary"]
  const compound = {} as RelationshipTables["compound"]
  for (const a of SEVEN_PLANETS) {
    temporary[a] = {}
    compound[a] = {}
    for (const b of SEVEN_PLANETS) {
      if (a === b) continue
      const t = temporaryRelation(signs[a], signs[b])
      temporary[a][b] = t
      compound[a][b] = compoundRelation(NATURAL_RELATIONS[a][b], t)
    }
  }
  return { temporary, compound }
}
