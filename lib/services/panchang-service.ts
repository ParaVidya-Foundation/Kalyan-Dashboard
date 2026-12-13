/**
 * Panchang of a day at a place. Contract: POST /api/panchang. The answer depends only on the
 * request, so it is kept in memory for the page session.
 */
import type { DayPanchang } from "../astro/day"
import type { BirthPlace, ChartOptions } from "../astro/types"
import { RequestCache } from "./cache"
import { postJson } from "./http"

const cache = new RequestCache(30)

export const panchangService = {
  day(date: string, place: BirthPlace, ayanamsa?: ChartOptions["ayanamsa"]): Promise<DayPanchang> {
    const body = { date, place, ayanamsa }
    return cache.get(JSON.stringify(body), Number.POSITIVE_INFINITY, () => postJson<DayPanchang>("predictive", "/api/panchang", body))
  },
}
