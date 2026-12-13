"use client"

import { MessageCircle } from "lucide-react"
import { usePreferences } from "@/components/auth/auth-provider"
import { useAssistantStore } from "@/lib/assistant-store"
import { chartLabel } from "@/lib/astro/chart-reading"
import type { BirthChart } from "@/lib/astro/types"
import { PLANET_HINDI, chartPlanets, type ChartInteraction } from "./chart-types"
import { NorthIndianChart } from "./north/NorthIndianChart"
import { SouthIndianChart } from "./south/SouthIndianChart"

type ChartDiagramProps = { chart: BirthChart; division?: number; /** Defaults to the user's saved chart style. */ style?: "north" | "south"; compact?: boolean; /** Whole degrees beside each planet (D1 only). */ degrees?: boolean; interaction?: ChartInteraction }

export function ChartDiagram({ chart, division = 1, style, compact, degrees, interaction }: ChartDiagramProps) {
  const prefs = usePreferences()
  const { ascendantSign, planets } = chartPlanets(chart, division, degrees && division === 1)
  const title = division === 1 ? "Rashi" : `D${division}`
  const named = prefs.locale === "hi" ? planets.map((p) => ({ ...p, abbr: PLANET_HINDI[p.id] })) : planets
  const Chart = (style ?? prefs.chartStyle) === "north" ? NorthIndianChart : SouthIndianChart
  return <Chart ascendantSign={ascendantSign} planets={named} title={title} compact={compact} interaction={interaction} />
}

/** A chart that opens in the chat when clicked, so questions are answered from it. */
export function AskableChart(props: ChartDiagramProps) {
  const { chart, division = 1 } = props
  const askAbout = useAssistantStore((s) => s.askAbout)
  return (
    <button
      type="button"
      onClick={() => askAbout(chart, division)}
      aria-label={`Ask about your ${chartLabel(division)} chart`}
      className="group flex w-full cursor-pointer flex-col items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-4"
    >
      <ChartDiagram {...props} />
      <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 group-hover:text-gray-900 group-hover:underline">
        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
        Ask about this chart
      </span>
    </button>
  )
}
