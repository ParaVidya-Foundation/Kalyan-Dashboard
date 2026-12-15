"use client"

import { useMemo, useState } from "react"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import type { ChartInteraction } from "@/components/charts/chart-types"
import { TableShell } from "@/components/astro/tables"
import { CONTRIBUTORS, ashtakavargaSigns, computePrastaraka } from "@/lib/astro/ashtakavarga"
import { SEVEN_PLANETS, SIGNS, type SevenPlanet } from "@/lib/astro/constants"
import type { BirthChart } from "@/lib/astro/types"
import { HOUSES, PLANET_COLORS, listOf, tint } from "@/lib/viz/planets"
import { extremes, houseIn, placementOf, savTone } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { BarGraph, Bullet, heat } from "./graphs"
import { Legend, Panel, PlanetBadge, PlanetName, Segmented, StatTile, TONE, TipBody, ToneTag, useTip } from "./kit"
import { useKundliInteraction } from "./kundli-explorer"
import { useTr } from "@/lib/i18n"

type Source = "all" | SevenPlanet
type Order = "house" | "sign"
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

export function AshtakavargaExplorer({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const { bav, sav } = chart.ashtakavarga
  const placement = useMemo(() => placementOf(chart, 1)!, [chart])
  const givers = useMemo(() => computePrastaraka(ashtakavargaSigns(chart.ascendant.sign, chart.planets)), [chart])
  const [source, setSource] = useState<Source>("all")
  const [order, setOrder] = useState<Order>("house")
  const [chartStyle] = useChartStyle()
  const { interaction, selection, onSelect } = useKundliInteraction(chart, 1, placement)
  const tip = useTip()

  const asc = chart.ascendant.sign
  const order12 = Array.from({ length: 12 }, (_, i) => (order === "house" ? (asc + i) % 12 : i))
  const house = (sign: number) => houseIn(placement, sign)
  const values = source === "all" ? sav : bav[source]
  const average = sum(values) / 12
  const sign = selection?.kind === "sign" ? selection.sign : null
  const x = extremes(sav)
  const spot = (signs: number[]) => listOf(signs.map((s) => tr("House {s} ({label})", { s: house(s), label: SIGNS[s].name })))
  const color = (s: number) => (source === "all" ? TONE[savTone(sav[s])].fill : PLANET_COLORS[source])
  const soft = (s: number) => (source === "all" ? TONE[savTone(sav[s])].soft : tint(PLANET_COLORS[source], values[s] / 18))

  const tipFor = (s: number) => (
    <TipBody title={tr("House {s} · {label}", { s: house(s), label: SIGNS[s].name })}>
      <p>
        {values[s]} {source === "all" ? tr("bindus in total") : tr("of 8 bindus for {source}", { source })}
      </p>
      <p>{tr(HOUSES[house(s) - 1].governs)}</p>
    </TipBody>
  )
  const ix: ChartInteraction = { ...interaction, values, fill: soft, lit: undefined, tip: (s) => (s.kind === "sign" ? tip.on(tipFor(s.sign)) : {}), describe: (s) => (s.kind === "sign" ? tr("House {sign}, {label}: {value} bindus", { sign: house(s.sign), label: SIGNS[s.sign].name, value: values[s.sign] }) : s.id) }
  const pick = (s: number) => onSelect(sign === s ? null : { kind: "sign", sign: s })

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Most supported" value={tr("{max} bindus", { max: x.max })} sub={spot(x.maxAt)} />
        <StatTile label="Least supported" value={tr("{min} bindus", { min: x.min })} sub={spot(x.minAt)} />
        <StatTile label="Signs at 28 or more" value={tr("{count} of 12", { count: sav.filter((v) => savTone(v) === "good").length })} sub={tr("Average {value} · total {sav}", { value: (sum(sav) / 12).toFixed(1), sav: sum(sav) })} />
      </div>

      <Panel
        title={source === "all" ? "Sarvashtakavarga: all planets together" : tr("Bhinnashtakavarga: {source} alone", { source })}
        note={source === "all" ? "Points (bindus) each sign receives from the seven planets and the Lagna. A planet passing through a sign with more bindus tends to do better there." : tr("Points out of 8 that each sign gives to {source}. They matter most when {source} itself passes through that sign.", { source })}
        actions={
          <Segmented<Order>
            label="Order"
            value={order}
            onChange={setOrder}
            options={[
              { value: "house", label: "By house" },
              { value: "sign", label: "By sign" },
            ]}
          />
        }
      >
        <Segmented<Source>
          label="Whose bindus"
          value={source}
          onChange={setSource}
          className="mb-6 w-fit"
          options={[
            { value: "all", label: "All" },
            ...SEVEN_PLANETS.map((p) => ({
              value: p as Source,
              label: (
                <>
                  <PlanetBadge id={p} size={20} />
                  {tr(p)}
                </>
              ),
            })),
          ]}
        />
        <BarGraph
          bars={order12.map((s) => ({
            key: s,
            label: order === "house" ? house(s) : tr(SIGNS[s].abbr),
            sub: order === "house" ? tr(SIGNS[s].abbr) : house(s),
            name: tr("House {s}, {label}: {value} bindus", { s: house(s), label: SIGNS[s].name, value: values[s] }),
            value: values[s],
            color: color(s),
            tip: tipFor(s),
          }))}
          max={source === "all" ? Math.max(40, x.max) : 8}
          line={{ value: average, label: tr("Average {value}", { value: average.toFixed(1) }) }}
          selected={sign}
          onSelect={(k) => pick(Number(k))}
          tip={tip}
        />
        <div className="mt-4">
          {source === "all" ? (
            <Legend
              items={[
                { color: TONE.good.fill, label: "Strong, 28 or more" },
                { color: TONE.mid.fill, label: "Average, 25 to 27" },
                { color: TONE.weak.fill, label: "Weak, below 25" },
              ]}
            />
          ) : (
            <p className="text-xs text-gray-600">
              {tr("{source} has {values} bindus in all, out of a possible 96.", { source, values: sum(values) })}
            </p>
          )}
        </div>

        <div className="mt-8 grid items-start gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex flex-col items-center">
            <ChartDiagram chart={chart} style={chartStyle} interaction={ix} />
            <p className="mt-2 text-xs text-gray-600">{tr("The same bindus in your birth chart. Tap a house.")}</p>
          </div>
          {sign === null ? (
            <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/40 p-5 text-sm leading-relaxed text-gray-700">
              <p className="font-semibold text-gray-900">{tr("See where the bindus come from")}</p>
              <p className="mt-1">{source !== "all" ? tr("Tap a bar or a house to see how much each planet gives it, and which of the eight sources support {source} there.", { source }) : tr("Tap a bar or a house to see how much each planet gives it.")}</p>
            </div>
          ) : (
            <div key={sign} aria-live="polite" className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-5 motion-safe:animate-[rise_.3s_ease-out_both]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-gray-900">
                  {tr("House {sign} · {label}", { sign: house(sign), label: SIGNS[sign].name })}
                </h3>
                <ToneTag tone={savTone(sav[sign])} label={tr("{value} bindus", { value: sav[sign] })} />
              </div>
              <p className="text-sm text-gray-600">{tr(HOUSES[house(sign) - 1].governs)}</p>
              <ul className="mt-4 space-y-2.5">
                {SEVEN_PLANETS.map((p) => (
                  <li key={p} className={cn("grid grid-cols-[88px_minmax(0,1fr)_40px] items-center gap-3 rounded-lg text-sm", source === p && "font-semibold")}>
                    <PlanetName id={p} size={22} />
                    <Bullet value={bav[p][sign]} max={8} color={PLANET_COLORS[p]} />
                    <span className="text-right tabular-nums text-gray-900">{bav[p][sign]}/8</span>
                  </li>
                ))}
              </ul>
              {source !== "all" && (
                <div className="mt-4 border-t border-amber-100 pt-3">
                  <p className="text-xs font-medium text-gray-600">{tr("Who supports {source} in this sign", { source })}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CONTRIBUTORS.map((c) => {
                      const gives = givers[source][c][sign] === 1
                      return (
                        <span key={c} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", gives ? "bg-emerald-100 text-emerald-900" : "bg-gray-100 text-gray-600")}>
                          {gives ? "✓" : "–"} {tr(c)}
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Panel>

      <Panel title="Every planet, every house" note="Darker gold means more bindus. Each planet's own points run from 0 to 8. Tap a column heading to open that house above.">
        <TableShell>
          <thead>
            <tr>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600">{tr("Planet")}</th>
              {order12.map((s) => (
                <th key={s} className="p-0.5">
                  <button type="button" aria-pressed={sign === s} aria-label={tr("House {s}, {label}", { s: house(s), label: SIGNS[s].name })} onClick={() => pick(s)} className={cn("w-full min-w-9 rounded-lg py-1 text-xs font-semibold text-gray-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500", sign === s && "bg-amber-200")}>
                    {order === "house" ? house(s) : tr(SIGNS[s].abbr)}
                    <span className="block text-[11px] font-normal text-gray-600">{order === "house" ? tr(SIGNS[s].abbr) : house(s)}</span>
                  </button>
                </th>
              ))}
              <th className="px-3 py-2 text-right text-xs font-medium text-gray-600">{tr("Total")}</th>
            </tr>
          </thead>
          <tbody>
            {SEVEN_PLANETS.map((p) => (
              <tr key={p}>
                <th scope="row" className="px-3 py-1 text-left font-medium">
                  <PlanetName id={p} size={22} />
                </th>
                {order12.map((s) => (
                  <td key={s} className="p-0.5 text-center">
                    <span className="flex h-9 items-center justify-center rounded-md font-semibold tabular-nums" style={heat(bav[p][s] / 8)}>
                      {bav[p][s]}
                    </span>
                  </td>
                ))}
                <td className="px-3 text-right font-semibold tabular-nums">{sum(bav[p])}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-200">
              <th scope="row" className="px-3 py-1 text-left font-semibold">
                {tr("All")}
              </th>
              {order12.map((s) => {
                const t = TONE[savTone(sav[s])]
                return (
                  <td key={s} className="p-0.5 text-center">
                    <span className={cn("flex h-9 items-center justify-center rounded-md font-bold tabular-nums", t.text)} style={{ backgroundColor: t.soft }}>
                      {sav[s]}
                    </span>
                  </td>
                )
              })}
              <td className="px-3 text-right font-bold tabular-nums">{sum(sav)}</td>
            </tr>
          </tbody>
        </TableShell>
      </Panel>
      {tip.node}
    </div>
  )
}
