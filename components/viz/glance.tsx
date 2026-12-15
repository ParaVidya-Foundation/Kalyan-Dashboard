"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { SIGNS } from "@/lib/astro/constants"
import { VIMSHOTTARI_LEVELS } from "@/lib/astro/dasha"
import type { BirthChart } from "@/lib/astro/types"
import { listOf } from "@/lib/viz/planets"
import { extremes, houseIn, placementOf, savTone, shadbalaRanking, shadbalaTone } from "@/lib/viz/read"
import { DashaTimeline } from "./dasha-timeline"
import { BarGraph, Bullet } from "./graphs"
import { Panel, PlanetName, TONE, TipBody, useTip } from "./kit"
import { PLANET_COLORS } from "@/lib/viz/planets"
import { useTr } from "@/lib/i18n"

function More({ href, children }: { href: string; children: string }) {
  const tr = useTr()
  return (
    <Link href={href} className="group inline-flex min-h-9 items-center gap-1 rounded-lg text-sm font-medium text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
      {tr(children)}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  )
}

/** The three strength stories of a chart on the dashboard, each leading to its full page. */
export function ChartGlance({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const tip = useTip()
  const placement = placementOf(chart, 1)!
  const { sav } = chart.ashtakavarga
  const x = extremes(sav)
  const ranked = shadbalaRanking(chart)
  const order = Array.from({ length: 12 }, (_, i) => (chart.ascendant.sign + i) % 12)
  const max = ranked ? Math.max(1, ...ranked.map((r) => r.ratio)) * 1.05 : 1
  const houseList = (signs: number[]) => listOf(signs.map((s) => houseIn(placement, s)))
  return (
    <div className="@container space-y-5">
      <div className="grid gap-5 @3xl:grid-cols-2">
        <Panel title="House support" note={tr("House {maxAt} has the most Ashtakavarga bindus ({max}), house {minAt} the fewest ({min}).", { maxAt: houseList(x.maxAt), max: x.max, minAt: houseList(x.minAt), min: x.min })}>
          <BarGraph
            bars={order.map((s, i) => ({
              key: s,
              label: i + 1,
              name: tr("House {value}, {label}: {value2} bindus", { value: i + 1, label: SIGNS[s].name, value2: sav[s] }),
              value: sav[s],
              color: TONE[savTone(sav[s])].fill,
              tip: (
                <TipBody title={tr("House {value} · {label}", { value: i + 1, label: SIGNS[s].name })}>
                  <p>
                    {tr("{value} bindus, {value2}", { value: sav[s], value2: TONE[savTone(sav[s])].label.toLowerCase() })}
                  </p>
                </TipBody>
              ),
            }))}
            max={Math.max(40, x.max)}
            tip={tip}
            height={120}
          />
          <div className="mt-3">
            <More href="/calculations/ashtakavarga">{tr("Open Ashtakavarga")}</More>
          </div>
        </Panel>
        {ranked && (
          <Panel title="Planet strength" note="Shadbala as a share of each planet's own minimum. The dark mark is 100%.">
            <ul className="space-y-2.5">
              {ranked.map((r) => (
                <li key={r.id} className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-3 text-sm">
                  <PlanetName id={r.id} size={22} />
                  <Bullet value={r.ratio} target={1} max={max} color={PLANET_COLORS[r.id]} />
                  <span className={`text-right font-semibold tabular-nums ${TONE[shadbalaTone(r.ratio)].text}`}>{Math.round(r.ratio * 100)}%</span>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <More href="/calculations/shadbala">{tr("Open Shadbala")}</More>
            </div>
          </Panel>
        )}
      </div>
      <Panel title="Your life in dashas" note="Vimshottari periods drawn to scale. Tap one to open it." actions={<More href="/dasha/vimshottari">{tr("Open the full table")}</More>}>
        <DashaTimeline periods={chart.dashas.vimshottari.periods} levels={VIMSHOTTARI_LEVELS} birth={chart.meta.utc} />
      </Panel>
      {tip.node}
    </div>
  )
}
