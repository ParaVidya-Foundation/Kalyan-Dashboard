/**
 * Mean longitudes of the Sun and planets, referred to the mean equinox of date, in degrees.
 *
 * Source: J. Meeus, *Astronomical Algorithms* (2nd ed.), table 31.A (from the VSOP87
 * theory, Bretagnon & Francou 1988): L = a0 + a1·T + a2·T² + a3·T³, with T in Julian
 * centuries of TT from J2000.0. The geocentric mean Sun is the Earth's heliocentric mean
 * longitude + 180°.
 *
 * Used by Cheshta Bala, which classically works with the "mean planet" (madhyama graha).
 * Classical texts take it from Surya Siddhanta tables; these are the modern values of the
 * same quantity (see docs/astro-conventions.md for the difference this makes).
 *
 * Client-safe: no dependencies besides math.
 */
import { norm360 } from "./math"

export type MeanBody = "Earth" | "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn"

const COEFFICIENTS: Record<MeanBody, readonly [number, number, number, number]> = {
  Mercury: [252.250906, 149474.0722491, 0.0003035, 0.000000018],
  Venus: [181.979801, 58519.2130302, 0.00031014, 0.000000015],
  Earth: [100.466457, 36000.7698278, 0.00030322, 0.00000002],
  Mars: [355.433, 19141.6964471, 0.00031052, 0.000000016],
  Jupiter: [34.351519, 3036.3027748, 0.0002233, 0.000000037],
  Saturn: [50.077444, 1223.5110686, 0.00051908, -0.00000003],
}

/** Heliocentric mean longitude (mean equinox of date), degrees. `t` = Julian centuries TT since J2000.0. */
export function meanLongitude(body: MeanBody, t: number): number {
  const [a0, a1, a2, a3] = COEFFICIENTS[body]
  return norm360(a0 + a1 * t + a2 * t * t + a3 * t * t * t)
}

/** Geocentric mean longitude of the Sun (mean equinox of date), degrees. */
export function meanSunLongitude(t: number): number {
  return norm360(meanLongitude("Earth", t) + 180)
}
