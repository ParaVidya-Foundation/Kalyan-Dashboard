/**
 * Predictive service client: transits over the natal chart (with Sade Sati) and
 * Varshaphala (annual chart). Contract: POST /api/predictive with `kind`.
 *
 * Responses are cached in memory for the page session (see ./cache):
 * - varshaphala depends only on the input and year, so it is kept until evicted;
 * - transits and predictions are relative to "now", so they are reused for 10 minutes.
 * A caller that passes an AbortSignal bypasses the cache (an aborted shared request
 * would fail every other caller waiting on it).
 */
import type { TransitReport, Varshaphala } from "../astro/predictive"
import type { PredictionReport } from "../astro/prediction/engine"
import type { BirthInput, ChartOptions } from "../astro/types"
import { RequestCache } from "./cache"
import { postJson } from "./http"

const NOW_RELATIVE_TTL = 10 * 60 * 1000
const FOREVER = Number.POSITIVE_INFINITY
const DAY = 86_400_000

export const predictiveCache = new RequestCache(50)

function cached<T>(key: unknown, ttl: number, signal: AbortSignal | undefined, load: () => Promise<T>): Promise<T> {
  return signal ? load() : predictiveCache.get(JSON.stringify(key), ttl, load)
}

export const predictiveService = {
  transits(input: BirthInput, options?: ChartOptions, at?: Date, signal?: AbortSignal): Promise<TransitReport> {
    const body = { kind: "transits", input, options, at: at?.toISOString() }
    return cached(body, at ? FOREVER : NOW_RELATIVE_TTL, signal, () => postJson<TransitReport>("predictive", "/api/predictive", body, signal))
  },
  varshaphala(input: BirthInput, year: number, options?: ChartOptions, signal?: AbortSignal): Promise<Varshaphala> {
    const body = { kind: "varshaphala", input, options, year }
    return cached(body, FOREVER, signal, () => postJson<Varshaphala>("predictive", "/api/predictive", body, signal))
  },
  predictions(input: BirthInput, options?: ChartOptions, range?: { from?: Date; to?: Date }, signal?: AbortSignal): Promise<PredictionReport> {
    const body = { kind: "predictions", input, options, from: range?.from?.toISOString(), to: range?.to?.toISOString() }
    // "from" is usually "now", so key on the span length (in days) rather than the exact instant.
    const span = range?.from && range?.to ? Math.round((range.to.getTime() - range.from.getTime()) / DAY) : null
    const key = { kind: "predictions", input, options, span }
    return cached(key, NOW_RELATIVE_TTL, signal, () => postJson<PredictionReport>("predictive", "/api/predictive", body, signal))
  },
}
