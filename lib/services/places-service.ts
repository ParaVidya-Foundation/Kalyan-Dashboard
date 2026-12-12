/**
 * Places service client: city search with coordinates and IANA time zone.
 * Contract: GET /api/places?q=<query>.
 */
import type { PlaceResult } from "../places"
import { request, serviceUrl } from "./http"

export type { PlaceResult }

export const placesService = {
  search(q: string, signal?: AbortSignal): Promise<{ results: PlaceResult[] }> {
    return request(serviceUrl("places", `/api/places?q=${encodeURIComponent(q)}`), { signal })
  },
}
