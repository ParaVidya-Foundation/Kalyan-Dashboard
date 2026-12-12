"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, m as motion } from "framer-motion"
import { ChartStyleToggle } from "./ChartStyleToggle"
import { AskableChart } from "./chart-diagram"
import { chartPlanets } from "./chart-types"
import { BirthSummary, WithChart } from "@/components/astro/chart-guard"
import { usePreferences } from "@/components/auth/auth-provider"
import { useAssistantStore } from "@/lib/assistant-store"
import { SIGNS } from "@/lib/astro/constants"
import { VARGA_NAMES, type VargaDivision } from "@/lib/astro/varga"
import { useCurrentChart } from "@/lib/store"

export { ChartDiagram } from "./chart-diagram"

interface ChartSwitcherProps {
  /** Divisional chart number: 1 = Rashi, 9 = Navamsa, … */
  division?: VargaDivision
  /** Legacy prop: only `chartType` is used, as a label. */
  chart?: { chartType?: string }
}

export function ChartSwitcher({ division = 1, chart: legacy }: ChartSwitcherProps) {
  const prefs = usePreferences()
  const [styleChoice, setChartStyle] = useState<"north" | "south" | null>(null)
  const chartStyle = styleChoice ?? prefs.chartStyle

  // Opening a chart page puts that chart in the chat, ready for questions.
  const { chart: current } = useCurrentChart()
  const showChart = useAssistantStore((s) => s.showChart)
  useEffect(() => {
    if (current) showChart(current, division)
  }, [current, division, showChart])
  const label = legacy?.chartType ?? `D${division} - ${VARGA_NAMES[division].name}`

  return (
    <div className="mb-16">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="mb-1 text-lg font-semibold text-gray-900">{label}</h3>
          <p className="text-sm text-gray-500">{chartStyle === "north" ? "North Indian Style" : "South Indian Style"}</p>
        </div>
        <ChartStyleToggle currentStyle={chartStyle} onToggle={setChartStyle} />
      </div>

      <WithChart>
        {(chart) => {
          const { ascendantSign, planets } = chartPlanets(chart, division)
          return (
            <>
              <div className="mb-4">
                <BirthSummary chart={chart} />
              </div>
              <div className="relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-3xl border border-yellow-100/80 bg-gradient-to-br from-yellow-50/30 via-white to-yellow-50/20 p-4 shadow-[0_8px_32px_rgba(255,244,194,0.12)] sm:p-10">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={chartStyle}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="flex w-full justify-center"
                  >
                    <AskableChart chart={chart} division={division} style={chartStyle} />
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-6 overflow-x-auto rounded-2xl border border-gray-100">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-4 py-2 font-medium">Point</th>
                      <th className="px-4 py-2 font-medium">D{division} sign</th>
                      <th className="px-4 py-2 font-medium">House</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-gray-100">
                      <td className="px-4 py-2 font-medium">Ascendant</td>
                      <td className="px-4 py-2">{SIGNS[ascendantSign].name}</td>
                      <td className="px-4 py-2">1</td>
                    </tr>
                    {planets.map((p) => (
                      <tr key={p.id} className="border-t border-gray-100">
                        <td className="px-4 py-2 font-medium">
                          {p.id}
                          {p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? " (R)" : ""}
                        </td>
                        <td className="px-4 py-2">
                          {SIGNS[p.sign].name}
                          {division !== 1 && chart.planets.find((x) => x.id === p.id)?.sign === p.sign ? (
                            <span className="ml-2 rounded bg-yellow-100 px-1.5 py-0.5 text-xs text-yellow-800">Vargottama</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2">{((p.sign - ascendantSign + 12) % 12) + 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        }}
      </WithChart>

      <p className="mt-6 text-center text-xs font-medium tracking-wide text-gray-500">
        Sidereal zodiac · whole-sign houses · {chartStyle === "north" ? "North" : "South"} Indian style
      </p>
    </div>
  )
}
