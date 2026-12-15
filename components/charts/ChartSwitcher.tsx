"use client"

import { useEffect, useState } from "react"
import { Columns2 } from "lucide-react"
import { chartPlanets } from "./chart-types"
import { BirthSummary, WithChart } from "@/components/astro/chart-guard"
import { ChartCompare } from "@/components/viz/chart-compare"
import { Panel, PlanetName } from "@/components/viz/kit"
import { KundliExplorer } from "@/components/viz/kundli-explorer"
import { useAssistantStore } from "@/lib/assistant-store"
import { SIGNS } from "@/lib/astro/constants"
import { VARGA_NAMES, type VargaDivision } from "@/lib/astro/varga"
import { useCurrentChart } from "@/lib/store"
import { useTr } from "@/lib/i18n"

export { ChartDiagram } from "./chart-diagram"

interface ChartSwitcherProps {
  /** Divisional chart number: 1 = Rashi, 9 = Navamsa, … */
  division?: VargaDivision
  /** Legacy prop: only `chartType` is used, as a label. */
  chart?: { chartType?: string }
}

export function ChartSwitcher({ division = 1, chart: legacy }: ChartSwitcherProps) {
  const tr = useTr()
  const [comparing, setComparing] = useState(false)

  // Opening a chart page puts that chart in the chat, ready for questions.
  const { chart: current } = useCurrentChart()
  const showChart = useAssistantStore((s) => s.showChart)
  useEffect(() => {
    if (current) showChart(current, division)
  }, [current, division, showChart])
  const label = legacy?.chartType ?? `D${division} - ${tr(VARGA_NAMES[division].name)}`

  return (
    <div className="mb-16">
      <WithChart>
        {(chart) => {
          const { ascendantSign, planets } = chartPlanets(chart, division)
          return (
            <div className="space-y-6">
              <BirthSummary chart={chart} />
              <Panel
                title={label}
                note={VARGA_NAMES[division].signifies}
                actions={
                  <button
                    type="button"
                    aria-pressed={comparing}
                    onClick={() => setComparing((v) => !v)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-2xl bg-gray-900 px-4 text-sm font-semibold text-white transition hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                  >
                    <Columns2 className="h-4 w-4" aria-hidden />
                    {comparing ? tr("Close comparison") : tr("Compare")}
                  </button>
                }
              >
                <KundliExplorer key={division} chart={chart} division={division} />
              </Panel>

              {comparing && <ChartCompare chart={chart} division={division} />}

              <div className="overflow-x-auto rounded-2xl border border-gray-100">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-4 py-2 font-medium">{tr("Point")}</th>
                      <th className="px-4 py-2 font-medium">{tr("D{division} sign", { division })}</th>
                      <th className="px-4 py-2 font-medium">{tr("House")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-gray-100">
                      <td className="px-4 py-2 font-medium">{tr("Ascendant")}</td>
                      <td className="px-4 py-2">{tr(SIGNS[ascendantSign].name)}</td>
                      <td className="px-4 py-2">1</td>
                    </tr>
                    {planets.map((p) => (
                      <tr key={p.id} className="border-t border-gray-100">
                        <td className="px-4 py-2 font-medium">
                          <PlanetName id={p.id}>{p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? " (R)" : ""}</PlanetName>
                        </td>
                        <td className="px-4 py-2">
                          {tr(SIGNS[p.sign].name)}
                          {division !== 1 && chart.planets.find((x) => x.id === p.id)?.sign === p.sign ? (
                            <span className="ml-2 rounded bg-yellow-100 px-1.5 py-0.5 text-xs text-yellow-800">{tr("Vargottama")}</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2">{((p.sign - ascendantSign + 12) % 12) + 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        }}
      </WithChart>

      <p className="mt-6 text-center text-xs font-medium tracking-wide text-gray-500">
        {tr("Sidereal zodiac · whole-sign houses")}
      </p>
    </div>
  )
}
