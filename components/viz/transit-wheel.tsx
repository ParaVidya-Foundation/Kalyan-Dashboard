"use client"

import { useState } from "react"
import type { ChartInteraction, ChartSelection } from "@/components/charts/chart-types"
import { SIGNS } from "@/lib/astro/constants"
import { formatDms } from "@/lib/astro/math"
import type { TransitReport } from "@/lib/astro/predictive"
import type { BirthChart } from "@/lib/astro/types"
import { HOUSES, PLANET_COLORS, listOf } from "@/lib/viz/planets"
import { placementOf, savTone } from "@/lib/viz/read"
import { Panel, PlanetBadge, TipBody, ToneTag, useTip } from "./kit"
import { useKundliInteraction } from "./kundli-explorer"
import { ZodiacWheel, planetPoint } from "./zodiac-wheel"
import { useTr } from "@/lib/i18n"

/** The birth chart inside, the sky now outside, on one zodiac. */
export function TransitWheel({ chart, data }: { chart: BirthChart; data: TransitReport }) {
  const tr = useTr()
  const placement = placementOf(chart, 1)!
  const shared = useState<ChartSelection>(null)
  const [selection, onSelect] = shared
  const { interaction, tipNode } = useKundliInteraction(chart, 1, placement, shared)
  const tip = useTip()
  const t = (id: string) => data.planets.find((p) => p.id === id)!

  const inner: ChartInteraction = { ...interaction, lit: undefined, describe: (s) => (s.kind === "planet" ? tr("Birth {s}", { s: interaction.describe(s) }) : interaction.describe(s)) }
  const outer: ChartInteraction = {
    ...inner,
    describe: (s) => (s.kind === "planet" ? tr("{id} now in {signName}, house {houseFromLagna}", { id: s.id, signName: t(s.id).signName, houseFromLagna: t(s.id).houseFromLagna }) : interaction.describe(s)),
    tip: (s) => {
      if (s.kind === "sign") return interaction.tip(s)
      const p = t(s.id)
      return tip.on(
        <TipBody title={tr("{id} now", { id: p.id })}>
          <p>
            {tr("{signName} {degree}, house {houseFromLagna}", { signName: p.signName, degree: formatDms(p.degree, false), houseFromLagna: p.houseFromLagna })}
          </p>
          <p>{tr(p.nakshatra)}</p>
        </TipBody>,
      )
    },
  }

  const picked = selection?.kind === "planet" ? selection.id : null
  const now = picked && t(picked)
  const natal = picked && chart.planets.find((p) => p.id === picked)!
  const sign = selection?.kind === "sign" ? SIGNS[selection.sign] : null
  const through = sign ? data.planets.filter((p) => p.sign === sign.index).map((p) => p.id) : []

  return (
    <Panel title="The sky now over your birth chart" note="Inner ring: your birth planets. Outer ring, filled badges: the same planets today. Houses are counted from your Lagna.">
      <div className="grid items-center gap-6 @xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="-mx-3 flex justify-center @xl:mx-0">
          <ZodiacWheel ascendant={chart.ascendant.longitude} points={chart.planets.map(planetPoint)} outer={data.planets.map(planetPoint)} interaction={inner} outerInteraction={outer} label="Birth planets and today's transits on one zodiac" />
        </div>
        {now && natal ? (
          <div key={picked} aria-live="polite" className="rounded-2xl border bg-gradient-to-b from-white to-amber-50/40 p-5 motion-safe:animate-[rise_.3s_ease-out_both]" style={{ borderColor: `${PLANET_COLORS[now.id]}66` }}>
            <div className="flex items-center gap-3">
              <PlanetBadge id={now.id} size={40} />
              <h3 className="text-lg font-semibold text-gray-900">{tr("{id} now and at birth", { id: now.id })}</h3>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              {[
                { k: "Now", s: now.signName, d: now.degree, h: now.houseFromLagna },
                { k: "At birth", s: natal.signName, d: natal.degree, h: natal.house },
              ].map((c) => (
                <div key={c.k} className="rounded-xl bg-white p-3 ring-1 ring-amber-100">
                  <dt className="text-xs text-gray-600">{tr(c.k)}</dt>
                  <dd className="mt-0.5 font-semibold text-gray-900">
                    {tr(c.s)} {tr(formatDms(c.d, false))}
                  </dd>
                  <dd className="text-gray-700">{tr("House {h}", { h: c.h })}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm leading-relaxed text-gray-700">
              {tr("It is passing through your house {houseFromLagna}: {governs}. Counted from your Moon, that is house {houseFromMoon}.", { houseFromLagna: now.houseFromLagna, governs: HOUSES[now.houseFromLagna - 1].governs, houseFromMoon: now.houseFromMoon })}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-700">
              {tr("{signName} has {value} bindus in your chart", { signName: now.signName, value: chart.ashtakavarga.sav[now.sign] })}{" "}<ToneTag tone={savTone(chart.ashtakavarga.sav[now.sign])} />
            </p>
          </div>
        ) : sign ? (
          <div key={sign.index} aria-live="polite" className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-5 text-sm leading-relaxed text-gray-700 motion-safe:animate-[rise_.3s_ease-out_both]">
            <h3 className="text-lg font-semibold text-gray-900">
              {tr("House {value} · {label}", { value: ((sign.index - placement.ascendant + 12) % 12) + 1, label: sign.name })}
            </h3>
            <p>{tr(HOUSES[(sign.index - placement.ascendant + 12) % 12].governs)}</p>
            <p className="mt-3">
              <b className="text-gray-900">{tr("Passing through now:")}</b> {through.length ? tr(listOf(through)) : tr("no planet")}
            </p>
            <p>
              <b className="text-gray-900">{tr("There at birth:")}</b> {tr(listOf(chart.planets.filter((p) => p.sign === sign.index).map((p) => p.id)) || "no planet")}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/40 p-5">
            <p className="text-sm font-semibold text-gray-900">{tr("Pick a planet to compare now with birth")}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.planets.map((p) => (
                <button key={p.id} type="button" onClick={() => onSelect({ kind: "planet", id: p.id })} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-3 text-sm font-medium text-gray-800 ring-1 ring-amber-200/70 transition hover:ring-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                  <PlanetBadge id={p.id} size={26} />
                  {tr(p.id)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {tipNode}
      {tip.node}
    </Panel>
  )
}
