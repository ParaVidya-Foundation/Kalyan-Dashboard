/**
 * Matching service client: Ashtakoota (Guna Milan) and Manglik compatibility for two
 * birth inputs. Contract: POST /api/match.
 */
import type { MatchResult } from "../astro/matching"
import type { BirthChart, BirthInput, ChartOptions } from "../astro/types"
import { postJson } from "./http"

export interface MatchResponse {
  boy: { name: string; ascendant: string; moonSign: string; nakshatra: string; pada: number; manglik: BirthChart["manglik"] }
  girl: MatchResponse["boy"]
  match: MatchResult
  manglik: { boy: boolean; girl: boolean; compatible: boolean; note: string }
}

export const matchingService = {
  match(boy: BirthInput, girl: BirthInput, options?: ChartOptions, signal?: AbortSignal): Promise<MatchResponse> {
    return postJson("matching", "/api/match", { boy, girl, options }, signal)
  },
}
