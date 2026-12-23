/**
 * Krishnamurti Paddhati: Placidus cusps, star and sub-lords, and which houses a planet signifies.
 * Longitudes must use the Krishnamurti ayanamsa. Client-safe.
 */
import { NAKSHATRA_SPAN, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "../constants"
import { DEG, norm360 } from "../math"

/**
 * Tropical longitudes of the twelve Placidus cusps, or null where they don't exist: near and inside the
 * polar circles some degrees never rise or set.
 *
 * A degree of the ecliptic is above the horizon for its diurnal semi-arc either side of the meridian. Cusps 11 and
 * 12 are the degrees one and two thirds of their own diurnal semi-arc before the meridian; cusps 2 and 3 are two
 * thirds and one third of their own nocturnal semi-arc before the lower meridian. The semi-arc depends on the
 * degree itself, so each cusp is found by iteration.
 */
export function placidusCusps(ramc: number, obliquity: number, latitude: number, ascendant: number, midheaven: number): number[] | null {
  const eps = obliquity * DEG
  const phi = latitude * DEG
  if (Math.abs(latitude) >= 90 - obliquity) return null
  const cusp = (offset: number, below: boolean, fraction: number): number | null => {
    let ra = ramc + offset
    for (let i = 0; i < 100; i++) {
      const declination = Math.atan(Math.sin(ra * DEG) * Math.tan(eps))
      const sine = Math.tan(phi) * Math.tan(declination)
      if (Math.abs(sine) >= 1) return null
      const day = 90 + Math.asin(sine) / DEG
      const next = below ? ramc + 180 - (180 - day) * fraction : ramc + day * fraction
      const moved = Math.abs(next - ra)
      ra = next
      if (moved < 1e-9) return norm360(Math.atan2(Math.sin(ra * DEG), Math.cos(ra * DEG) * Math.cos(eps)) / DEG)
    }
    return null
  }
  const [c11, c12, c2, c3] = [cusp(30, false, 1 / 3), cusp(60, false, 2 / 3), cusp(120, true, 2 / 3), cusp(150, true, 1 / 3)]
  if (c11 === null || c12 === null || c2 === null || c3 === null) return null
  const opposite = (x: number) => norm360(x + 180)
  return [ascendant, c2, c3, opposite(midheaven), opposite(c11), opposite(c12), opposite(ascendant), opposite(c2), opposite(c3), midheaven, c11, c12]
}

export interface Lords {
  sign: PlanetId
  star: PlanetId
  sub: PlanetId
}
/** Sign, star (nakshatra) and sub-lord. A star is divided in the Vimshottari proportions, from its own lord on. */
export function lordsOf(longitude: number): Lords {
  const lon = norm360(longitude)
  const star = Math.min(26, Math.floor((lon * 27) / 360))
  const first = star % 9
  // Years (of 120) covered inside the star. The tiny step keeps exact boundaries in the part they open.
  let years = ((lon - star * NAKSHATRA_SPAN) / NAKSHATRA_SPAN) * 120 + 1e-9
  let i = 0
  while (i < 8 && years >= VIMSHOTTARI_YEARS[VIMSHOTTARI_ORDER[(first + i) % 9]]) years -= VIMSHOTTARI_YEARS[VIMSHOTTARI_ORDER[(first + i++) % 9]]
  return { sign: SIGNS[Math.floor(lon / 30) % 12].lord, star: VIMSHOTTARI_ORDER[first], sub: VIMSHOTTARI_ORDER[(first + i) % 9] }
}

/** House (1–12) of a longitude: a house runs from its own cusp to the next. */
export function houseOfCusps(longitude: number, cusps: readonly number[]): number {
  for (let i = 0; i < 12; i++) if (norm360(longitude - cusps[i]) < norm360(cusps[(i + 1) % 12] - cusps[i])) return i + 1
  return 12
}
