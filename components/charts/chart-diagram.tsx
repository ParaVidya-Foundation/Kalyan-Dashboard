"use client"

import { usePreferences } from "@/components/auth/auth-provider"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import type { BirthChart } from "@/lib/astro/types"
import { PLANET_HINDI, chartPlanets, type ChartInteraction } from "./chart-types"
import { NorthIndianChart } from "./north/NorthIndianChart"
import { SouthIndianChart } from "./south/SouthIndianChart"
import { useLocale, useTr } from "@/lib/i18n"

type ChartDiagramProps = { chart: BirthChart; division?: number; /** Defaults to the reader's chart style. */ style?: "north" | "south"; compact?: boolean; /** Whole degrees beside each planet (D1 only). */ degrees?: boolean; interaction?: ChartInteraction }

export function ChartDiagram({ chart, division = 1, style, compact, degrees, interaction }: ChartDiagramProps) {
  const prefs = usePreferences()
  const { ascendantSign, planets } = chartPlanets(chart, division, degrees && division === 1)
  const title = division === 1 ? "Rashi" : `D${division}`
  const tr = useTr()
  const english = useLocale() === "en"
  const [ownStyle] = useChartStyle()
  const named = planets.map((p) => ({ ...p, abbr: english ? (prefs.locale === "hi" ? PLANET_HINDI[p.id] : p.abbr) : tr(p.abbr) }))
  const Chart = (style ?? ownStyle) === "north" ? NorthIndianChart : SouthIndianChart
  return <Chart ascendantSign={ascendantSign} planets={named} title={title} compact={compact} interaction={interaction} />
}
