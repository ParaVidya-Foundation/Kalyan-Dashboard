/**
 * Typed browser client for the astrology API.
 *
 * A facade over the per-domain service clients in `lib/services/`; existing callers
 * keep using `astroAPI`. New code can import a single service client directly.
 */
import type { BirthChart, BirthInput, BirthPlace, ChartOptions } from "./astro/types"
import { chartService } from "./services/chart-service"
import { matchingService, type MatchResponse } from "./services/matching-service"
import { panchangService } from "./services/panchang-service"
import { placesService, type PlaceResult } from "./services/places-service"
import { predictiveService } from "./services/predictive-service"

export { ApiError } from "./services/http"
export type { BirthChart, BirthInput, ChartOptions, MatchResponse, PlaceResult }

/** @deprecated Use BirthChart. Kept so older imports keep compiling. */
export type KundliData = BirthChart

export const astroAPI = {
  generateChart: (input: BirthInput, options?: ChartOptions) => chartService.generate(input, options),
  searchPlaces: (q: string, signal?: AbortSignal) => placesService.search(q, signal),
  match: (boy: BirthInput, girl: BirthInput, options?: ChartOptions) => matchingService.match(boy, girl, options),
  day: (date: string, place: BirthPlace, ayanamsa?: ChartOptions["ayanamsa"]) => panchangService.day(date, place, ayanamsa),
  transits: (input: BirthInput, options?: ChartOptions, at?: Date) => predictiveService.transits(input, options, at),
  varshaphala: (input: BirthInput, year: number, options?: ChartOptions) => predictiveService.varshaphala(input, year, options),
  predictions: (input: BirthInput, options?: ChartOptions, range?: { from?: Date; to?: Date }) => predictiveService.predictions(input, options, range),
}
