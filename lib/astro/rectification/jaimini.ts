/** Jaimini pieces needed for rectification: chara karakas, sign aspects and a fast Chara Dasha lookup. Client-safe. */
import { SEVEN_PLANETS, type PlanetId, type SevenPlanet } from "../constants"
import { charaDashaYears, charaSequenceForward, type CharaInput } from "../dasha"
import { KARAKAS, type Karaka } from "./rules"

/** Seven-karaka scheme: the seven planets by degree within their sign, highest first. */
export function charaKarakas(degrees: Record<PlanetId, number>): Record<Karaka, SevenPlanet> {
  const order = [...SEVEN_PLANETS].sort((a, b) => degrees[b] - degrees[a])
  return Object.fromEntries(KARAKAS.map((k, i) => [k, order[i]])) as Record<Karaka, SevenPlanet>
}

/** Rashi drishti: movable signs and fixed signs aspect each other except the neighbour; dual signs aspect each other. */
export function signAspects(from: number, to: number): boolean {
  if (from === to) return false
  const [a, b] = [from % 3, to % 3]
  if (a === 2 || b === 2) return a === b
  const gap = (to - from + 12) % 12
  return a !== b && gap !== 1 && gap !== 11
}

export interface CharaYears {
  order: number[]
  years: number[]
  total: number
}
export function charaYears(input: CharaInput): CharaYears {
  const step = charaSequenceForward(input.ascSign) ? 1 : 11
  const order = Array.from({ length: 12 }, (_, i) => (input.ascSign + i * step) % 12)
  const years = order.map((s) => charaDashaYears(s, input))
  return { order, years, total: years.reduce((a, b) => a + b, 0) }
}
/** Mahadasha and Antardasha signs `age` dasha years after birth. Same rules as charaDasha(), without building it. */
export function charaAt({ order, years, total }: CharaYears, age: number): [number, number] {
  let left = age % total
  let i = 0
  while (i < 11 && left >= years[i]) left -= years[i++]
  const sign = order[i]
  const part = Math.min(11, Math.floor((left / years[i]) * 12)) + 1
  return [sign, (sign + (charaSequenceForward(sign) ? part : 12 - part)) % 12]
}
