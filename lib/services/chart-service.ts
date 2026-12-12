/**
 * Chart service client: birth details → full BirthChart (planets, houses, vargas,
 * dashas, Ashtakavarga, yogas, Panchang). Contract: POST /api/kundli/generate.
 */
import type { GenerateRequest } from "../astro/schema"
import type { BirthChart, BirthInput, ChartOptions } from "../astro/types"
import { postJson } from "./http"

export const chartService = {
  generate(input: BirthInput, options?: ChartOptions, signal?: AbortSignal): Promise<BirthChart> {
    const body: GenerateRequest = { ...input, options }
    return postJson("chart", "/api/kundli/generate", body, signal)
  },
}
