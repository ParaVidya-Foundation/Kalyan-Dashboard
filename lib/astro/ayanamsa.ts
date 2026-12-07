/**
 * Ayanamsa (precession offset between tropical and sidereal zodiacs).
 *
 * Each system is defined, as in the Swiss Ephemeris, by a reference epoch t0 and
 * the ayanamsa value at that epoch; the value at any other date adds the general
 * precession in longitude (IAU 1976, Lieske et al.) accumulated since t0.
 * These are *mean* ayanamsas; nutation is handled separately by the caller.
 */

export type AyanamsaId = "lahiri" | "raman" | "krishnamurti" | "fagan_bradley"

interface AyanamsaDef {
  label: string
  /** Julian Day (TT) of the reference epoch. */
  t0: number
  /** Ayanamsa in degrees at t0. */
  value0: number
}

export const AYANAMSAS: Record<AyanamsaId, AyanamsaDef> = {
  // Indian Calendar Reform Committee (N.C. Lahiri), as defined in Swiss Ephemeris.
  lahiri: { label: "Lahiri (Chitrapaksha)", t0: 2435553.5, value0: 23.250182778 - 0.004658035 },
  raman: { label: "B.V. Raman", t0: 2415020.0, value0: 360 - 338.98556 },
  krishnamurti: { label: "Krishnamurti (KP)", t0: 2415020.0, value0: 360 - 337.636111 },
  fagan_bradley: { label: "Fagan/Bradley", t0: 2433282.42346, value0: 24.042044444 },
}

const J2000 = 2451545.0

/** General precession in longitude since J2000, arcseconds (IAU 1976). */
function generalPrecessionArcsec(jdTT: number): number {
  const T = (jdTT - J2000) / 36525
  return 5029.0966 * T + 1.11113 * T * T - 0.000006 * T * T * T
}

/** Mean ayanamsa in degrees for the given Julian Day (TT). */
export function meanAyanamsa(jdTT: number, id: AyanamsaId = "lahiri"): number {
  const def = AYANAMSAS[id]
  return def.value0 + (generalPrecessionArcsec(jdTT) - generalPrecessionArcsec(def.t0)) / 3600
}
