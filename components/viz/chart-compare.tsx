"use client"

import { useMemo, useState } from "react"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import type { ChartSelection } from "@/components/charts/chart-types"
import { TableShell } from "@/components/astro/tables"
import { SIGNS } from "@/lib/astro/constants"
import type { BirthChart } from "@/lib/astro/types"
import { VARGA_DIVISIONS, VARGA_NAMES, type VargaDivision } from "@/lib/astro/varga"
import { chartKey, useKundliStore } from "@/lib/store"
import { comparePlacements, placementOf, type Placement } from "@/lib/viz/read"
import { useKundliInteraction } from "./kundli-explorer"
import { Panel, PlanetName } from "./kit"
import { Tx, useTr } from "@/lib/i18n"

const vargaLabel = (d: number) => `D${d} ${VARGA_NAMES[d as VargaDivision]?.name ?? ""}`

function Side({ chart, division, placement, title, shared }: { chart: BirthChart; division: number; placement: Placement; title: string; shared: [ChartSelection, (s: ChartSelection) => void] }) {
  const tr = useTr()
  const [chartStyle] = useChartStyle()
  const { interaction, tipNode } = useKundliInteraction(chart, division, placement, shared)
  return (
    <div className="flex min-w-0 flex-col items-center">
      <p className="mb-2 text-center text-sm font-semibold text-gray-900">{tr(title)}</p>
      <ChartDiagram chart={chart} division={division} style={chartStyle} interaction={interaction} />
      {tipNode}
    </div>
  )
}

/** Two charts side by side: another division of this kundli, or the same division of a saved one. */
export function ChartCompare({ chart, division }: { chart: BirthChart; division: number }) {
  const tr = useTr()
  const saved = useKundliStore((s) => s.savedCharts)
  const others = useMemo(() => {
    const own = chartKey(chart)
    return saved.filter((s) => chartKey(s.chart) !== own)
  }, [saved, chart])
  const [pick, setPick] = useState(`d:${division === 1 ? 9 : 1}`)
  const shared = useState<ChartSelection>(null)

  const other = pick.startsWith("k:") ? others.find((s) => s.id === pick.slice(2)) : undefined
  const bChart = other?.chart ?? chart
  const bDivision = pick.startsWith("d:") ? Number(pick.slice(2)) : division
  const a = useMemo(() => placementOf(chart, division), [chart, division])
  const b = useMemo(() => placementOf(bChart, bDivision), [bChart, bDivision])
  const rows = useMemo(() => (a && b ? comparePlacements(a, b) : []), [a, b])
  if (!a) return null

  const aTitle = other ? `${chart.input.name} · D${division}` : vargaLabel(division)
  const bTitle = other ? `${bChart.input.name} · D${bDivision}` : vargaLabel(bDivision)
  const same = rows.filter((r) => r.sameSign).map((r) => r.id)

  return (
    <Panel
      title="Compare charts"
      note="Pick a planet or house in either chart and it is marked in both."
      actions={
        <label className="flex max-w-full flex-col gap-1 text-xs font-medium text-gray-600">
          {tr("Compare with")}
          <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-10 max-w-full rounded-xl border border-amber-200 bg-white px-3 text-sm font-medium text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            <optgroup label={tr("Another chart of this kundli")}>
              {VARGA_DIVISIONS.filter((d) => d !== division && placementOf(chart, d)).map((d) => (
                <option key={d} value={`d:${d}`}>
                  {tr(vargaLabel(d))}
                </option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label={tr("D{division} of a saved kundli", { division })}>
                {others.map((s) => (
                  <option key={s.id} value={`k:${s.id}`}>
                    {s.chart.input.name} ({s.chart.input.date})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      }
    >
      <div className="grid gap-6 @lg:grid-cols-2">
        <Side chart={chart} division={division} placement={a} title={aTitle} shared={shared} />
        {b ? <Side chart={bChart} division={bDivision} placement={b} title={bTitle} shared={shared} /> : <p className="self-center text-sm text-gray-600">{tr("That saved chart does not hold D{bDivision}.", { bDivision })}</p>}
      </div>
      {b && (
        <>
          <p className="my-4 text-sm text-gray-700">
            {same.length ? (
              <Tx k="{same} of {count} points are in the same sign in both: {list}." v={{ same: <b>{same.length}</b>, count: rows.length, list: same.join(", ") }} />
            ) : (
              tr("No point falls in the same sign in both charts.")
            )}
          </p>
          <TableShell>
            <thead className="bg-amber-50/60 text-left text-gray-600">
              <tr>
                {["Point", aTitle, bTitle, "Match"].map((h, i) => (
                  <th key={i} className="px-3 py-2 font-medium">
                    {tr(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td className="px-3 py-2 font-medium">{r.id === "Ascendant" ? tr("Ascendant") : <PlanetName id={r.id} />}</td>
                  {[r.a, r.b].map((x, i) => (
                    <td key={i} className="whitespace-nowrap px-3 py-2">
                      {tr(SIGNS[x.sign].name)} <span className="text-gray-600">{tr("· house {house}", { house: x.house })}</span>
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2">
                    {r.sameSign ? <span className="font-medium text-emerald-800">{tr("✓ Same sign")}</span> : r.sameHouse && r.id !== "Ascendant" ? tr("Same house") : <span className="text-gray-500">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        </>
      )}
    </Panel>
  )
}
