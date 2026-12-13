/**
 * Matching service client: Ashtakoota (Guna Milan) and Manglik compatibility for two
 * birth inputs. Contract: POST /api/match.
 */
import type { Compatibility } from "../astro/compatibility"
import type { MatchCheck } from "../astro/match-checks"
import type { MatchResult } from "../astro/matching"
import type { BirthChart, BirthInput, ChartOptions } from "../astro/types"
import { postJson } from "./http"

export interface MatchResponse {
  boy: { name: string; gender?: BirthInput["gender"]; ascendant: string; moonSign: string; nakshatra: string; pada: number; manglik: BirthChart["manglik"] }
  girl: MatchResponse["boy"]
  match: MatchResult
  /** Absent in reports kept from before the marriage reading was added. */
  analysis?: Compatibility
  checks?: MatchCheck[]
  settings?: { ayanamsa: string; node: "mean" | "true"; warnings: { name: string; message: string }[] }
  manglik: { boy: boolean; girl: boolean; compatible: boolean; note: string }
}

export const matchingService = {
  match(boy: BirthInput, girl: BirthInput, options?: ChartOptions, signal?: AbortSignal): Promise<MatchResponse> {
    return postJson("matching", "/api/match", { boy, girl, options }, signal)
  },
}
