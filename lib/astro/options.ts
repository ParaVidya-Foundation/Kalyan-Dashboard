/**
 * Calculation options. Every engine call receives its options explicitly; there is no
 * module-level mutable setting. Defaults live here and only here, so a result can
 * always be reproduced from `{ input, resolved options, ENGINE_VERSION }`.
 *
 * Client-safe: type-only imports.
 */
import type { AyanamsaId } from "./ayanamsa"
import type { DashaYearId } from "./dasha"
import type { NodeType, SunriseMode } from "./ephemeris"
import type { ChartOptions } from "./types"

/** Options with every default filled in. */
export interface ResolvedChartOptions {
  ayanamsa: AyanamsaId
  nodeType: NodeType
  sunrise: SunriseMode
  dashaYear: DashaYearId
}

export const DEFAULT_CHART_OPTIONS: Readonly<ResolvedChartOptions> = Object.freeze({
  ayanamsa: "lahiri",
  nodeType: "mean",
  sunrise: "upper-limb-refracted",
  dashaYear: "julian",
})

export function resolveChartOptions(options: ChartOptions = {}): ResolvedChartOptions {
  return {
    ayanamsa: options.ayanamsa ?? DEFAULT_CHART_OPTIONS.ayanamsa,
    nodeType: options.nodeType ?? DEFAULT_CHART_OPTIONS.nodeType,
    sunrise: options.sunrise ?? DEFAULT_CHART_OPTIONS.sunrise,
    dashaYear: options.dashaYear ?? DEFAULT_CHART_OPTIONS.dashaYear,
  }
}
