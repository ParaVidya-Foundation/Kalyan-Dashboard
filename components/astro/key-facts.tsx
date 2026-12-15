"use client"

import { activePeriods } from "@/lib/astro/dasha"
import type { BirthChart } from "@/lib/astro/types"
import { useTr } from "@/lib/i18n"

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const tr = useTr()
  return (
    <div className="rounded-xl border border-yellow-100 bg-yellow-50/40 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{tr(label)}</p>
      <p className="mt-1 font-semibold text-gray-900">{tr(value)}</p>
      {sub && <p className="text-xs text-gray-500">{tr(sub)}</p>}
    </div>
  )
}

export function KeyFacts({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const moon = chart.planets.find((p) => p.id === "Moon")!
  const sun = chart.planets.find((p) => p.id === "Sun")!
  const now = activePeriods(chart.dashas.vimshottari.periods, new Date())
  const p = chart.panchang
  const manglik = chart.manglik.fromLagna || chart.manglik.fromMoon
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Fact label="Lagna" value={chart.ascendant.signName} sub={tr("{nakshatra} pada {pada}", { nakshatra: chart.ascendant.nakshatra, pada: chart.ascendant.pada })} />
      <Fact label="Rashi (Moon sign)" value={moon.signName} sub={tr("{nakshatra} pada {pada}", { nakshatra: moon.nakshatra, pada: moon.pada })} />
      <Fact label="Sun sign (sidereal)" value={sun.signName} sub={sun.nakshatra} />
      <Fact
        label="Current dasha"
        value={now.length ? now.slice(0, 2).map((x) => x.lord).join(" / ") : "—"}
        sub={now[0] ? tr("Mahadasha until {name}", { name: now[0].end.slice(0, 10) }) : undefined}
      />
      <Fact label="Tithi" value={`${p.tithi.paksha} ${p.tithi.name}`} sub={`${p.vara.name}`} />
      <Fact label="Yoga / Karana" value={p.yoga.name} sub={p.karana.name} />
      <Fact label="Mangal dosha" value={manglik ? "Present" : "Absent"} sub={tr("Mars in house {marsHouse}", { marsHouse: chart.manglik.marsHouse })} />
      <Fact label="Ayanamsa" value={chart.meta.ayanamsaName} sub={`${chart.meta.ayanamsaValue.toFixed(4)}°`} />
    </div>
  )
}
