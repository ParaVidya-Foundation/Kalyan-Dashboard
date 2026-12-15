"use client"

import { MessageCircle } from "lucide-react"
import { usePreferences } from "@/components/auth/auth-provider"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { useAssistantStore } from "@/lib/assistant-store"
import { chartLabel } from "@/lib/astro/chart-reading"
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

/** A chart that opens in the chat when clicked, so questions are answered from it. */
export function AskableChart(props: ChartDiagramProps) {
  const tr = useTr()
  const { chart, division = 1 } = props
  const askAbout = useAssistantStore((s) => s.askAbout)
  return (
    <button
      type="button"
      onClick={() => askAbout(chart, division)}
      aria-label={tr("Ask about your {division} chart", { division: chartLabel(division) })}
      className="group flex w-full cursor-pointer flex-col items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-4"
    >
      <ChartDiagram {...props} />
      <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 group-hover:text-gray-900 group-hover:underline">
        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
        {tr("Ask about this chart")}
      </span>
    </button>
  )
}
