/**
 * Predictive service client: transits over the natal chart (with Sade Sati) and
 * Varshaphala (annual chart). Contract: POST /api/predictive with `kind`.
 */
import type { TransitReport, Varshaphala } from "../astro/predictive"
import type { BirthInput, ChartOptions } from "../astro/types"
import { postJson } from "./http"

export const predictiveService = {
  transits(input: BirthInput, options?: ChartOptions, at?: Date, signal?: AbortSignal): Promise<TransitReport> {
    return postJson("predictive", "/api/predictive", { kind: "transits", input, options, at: at?.toISOString() }, signal)
  },
  varshaphala(input: BirthInput, year: number, options?: ChartOptions, signal?: AbortSignal): Promise<Varshaphala> {
    return postJson("predictive", "/api/predictive", { kind: "varshaphala", input, options, year }, signal)
  },
}
