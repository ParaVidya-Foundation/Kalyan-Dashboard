/**
 * Reference tests: engine results against external sources recorded in ./fixtures
 * (see fixtures/README.md). Each assertion message carries the source, case, expected
 * and actual values so a failure is self-explanatory.
 */
import * as A from "astronomy-engine"
import { describe, expect, it } from "vitest"
import type { AyanamsaId } from "../ayanamsa"
import { apparentPosition, makeContext, sunEvents, type SunriseMode } from "../ephemeris"
import { angleDiff } from "../math"
import AYANAMSA from "./fixtures/ayanamsa-swiss-ephemeris.json"
import JPL from "./fixtures/ephemeris-jpl-horizons.json"
import SUNRISE from "./fixtures/sunrise-jpl-horizons.json"

type Graha = "Sun" | "Moon" | "Mars" | "Mercury" | "Jupiter" | "Venus" | "Saturn"
const arcsec = (a: number, b: number) => Math.abs(angleDiff(a, b)) * 3600
const report = (source: string, id: string, what: string, expected: number, actual: number, unit: string, tol: number) =>
  `${source} | case ${id} | ${what}: expected ${expected}, actual ${actual.toFixed(7)}, tolerance ${tol}${unit}`

/** Engine ΔT (TT − UT) in seconds at a UTC instant. */
function engineDeltaT(utc: Date): number {
  const t = A.MakeTime(utc)
  return (t.tt - t.ut) * 86400
}

describe("planet positions vs NASA JPL Horizons (DE441)", () => {
  const tol = JPL.tolerance
  for (const c of JPL.cases) {
    it(`${c.id}: all grahas at the same Terrestrial Time`, () => {
      const utc = new Date(c.input.utc)
      // Evaluate at Horizons' TT so the test measures the ephemeris, not the ΔT model.
      const shiftMs = (c.input.horizonsDeltaTSeconds - engineDeltaT(utc)) * 1000
      const ctx = makeContext(new Date(utc.getTime() + shiftMs))
      for (const [body, exp] of Object.entries(c.expected) as [Graha, (typeof c.expected)["Sun"]][]) {
        const p = apparentPosition(ctx, body)
        const src = "JPL Horizons"
        expect(arcsec(p.tropicalLongitude, exp.longitude), report(src, c.id, `${body} longitude`, exp.longitude, p.tropicalLongitude, "″", tol.longitude_arcsec)).toBeLessThanOrEqual(tol.longitude_arcsec)
        expect(Math.abs(p.latitude - exp.latitude) * 3600, report(src, c.id, `${body} latitude`, exp.latitude, p.latitude, "″", tol.latitude_arcsec)).toBeLessThanOrEqual(tol.latitude_arcsec)
        expect(arcsec(p.rightAscension, exp.rightAscension), report(src, c.id, `${body} RA`, exp.rightAscension, p.rightAscension, "″", tol.rightAscension_arcsec)).toBeLessThanOrEqual(tol.rightAscension_arcsec)
        expect(Math.abs(p.declination - exp.declination) * 3600, report(src, c.id, `${body} declination`, exp.declination, p.declination, "″", tol.declination_arcsec)).toBeLessThanOrEqual(tol.declination_arcsec)
      }
    })
  }

  it("ΔT model: agrees with Horizons (within 6 s) for past dates; future ΔT is a documented convention difference", () => {
    for (const c of JPL.cases) {
      const ours = engineDeltaT(new Date(c.input.utc))
      const diff = ours - c.input.horizonsDeltaTSeconds
      if (c.input.utc < "2025") expect(Math.abs(diff), `${c.id}: engine ΔT ${ours.toFixed(2)} s, Horizons ${c.input.horizonsDeltaTSeconds} s`).toBeLessThan(6)
      // Horizons freezes ΔT at ~69.18 s after the present; astronomy-engine extrapolates.
      else expect(diff, `${c.id}: future ΔT extrapolation should be larger than Horizons' frozen value`).toBeGreaterThan(0)
    }
  })
})

describe("ayanamsa vs Swiss Ephemeris", () => {
  for (const c of AYANAMSA.cases) {
    it(`${c.id}: Lahiri, Raman, Krishnamurti, Fagan/Bradley`, () => {
      for (const [id, expected] of Object.entries(c.expected) as [AyanamsaId, number][]) {
        const actual = makeContext(new Date(c.input.utc), id).trueAyanamsa
        expect(arcsec(actual, expected), report("Swiss Ephemeris", c.id, `${id} ayanamsa`, expected, actual, "″", AYANAMSA.tolerance.arcsec)).toBeLessThanOrEqual(AYANAMSA.tolerance.arcsec)
      }
    })
  }
})

describe("sunrise and sunset vs NASA JPL Horizons", () => {
  const expectedAltitude = (mode: SunriseMode, semiDiameter: number) =>
    mode === "upper-limb-refracted" ? -(34 / 60 + semiDiameter) : mode === "centre-refracted" ? -34 / 60 : 0

  for (const c of SUNRISE.cases) {
    it(c.id, () => {
      const mode = c.input.mode as SunriseMode
      const ev = sunEvents(new Date(c.input.aroundUtc), c.input.latitude, c.input.longitude, mode)
      // 1. The engine still produces the instants Horizons was queried at.
      expect(Math.abs(ev.sunrise!.getTime() - Date.parse(c.input.engineSunrise)) / 1000, `${c.id} sunrise instant`).toBeLessThanOrEqual(SUNRISE.tolerance.instant_seconds)
      expect(Math.abs(ev.sunset!.getTime() - Date.parse(c.input.engineSunset)) / 1000, `${c.id} sunset instant`).toBeLessThanOrEqual(SUNRISE.tolerance.instant_seconds)
      // 2. At those instants the Sun's centre is at the altitude the mode defines.
      const target = expectedAltitude(mode, c.expected.semiDiameterDeg)
      const tol = SUNRISE.tolerance.elevation_deg
      expect(Math.abs(c.expected.sunriseAirlessElevation - target), report("JPL Horizons", c.id, "sunrise centre altitude", target, c.expected.sunriseAirlessElevation, "°", tol)).toBeLessThanOrEqual(tol)
      expect(Math.abs(c.expected.sunsetAirlessElevation - target), report("JPL Horizons", c.id, "sunset centre altitude", target, c.expected.sunsetAirlessElevation, "°", tol)).toBeLessThanOrEqual(tol)
    })
  }
})
