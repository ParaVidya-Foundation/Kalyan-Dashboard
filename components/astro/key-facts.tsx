"use client"

import { activePeriods } from "@/lib/astro/dasha"
import type { BirthChart } from "@/lib/astro/types"
import type { ReactNode } from "react"
import { useTr } from "@/lib/i18n"
import { Term } from "@/components/education/library/term"
import { slugForName } from "@/lib/library/slugs"

/** A value with an infotip when it names a sign, graha or nakshatra ("Mars / Venus" gets two). */
function Named({ text }: { text: string }) {
  const tr = useTr()
  const parts = text.split(/( \/ )/)
  return (
    <>
      {parts.map((p, i) => {
        const slug = slugForName(p)
        return slug ? <Term key={i} slug={slug}>{tr(p)}</Term> : <span key={i}>{tr(p)}</span>
      })}
    </>
  )
}

function Fact({ label, value, sub, term }: { label: string; value: string; sub?: string | ReactNode; term?: string }) {
  const tr = useTr()
  return (
    <div className="min-w-0 rounded-xl border border-yellow-100 bg-yellow-50/40 px-4 py-3 [overflow-wrap:anywhere] max-[359px]:px-3">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{term ? <Term slug={term} quiet>{tr(label)}</Term> : tr(label)}</p>
      <p className="mt-1 font-semibold text-gray-900"><Named text={value} /></p>
      {sub && <p className="text-xs text-gray-500">{typeof sub === "string" ? <Named text={sub} /> : sub}</p>}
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
      <Fact term="lagna" label="Lagna" value={chart.ascendant.signName} sub={<><Named text={chart.ascendant.nakshatra} /> · {tr("Pada")} {chart.ascendant.pada}</>} />
      <Fact term="rashi" label="Rashi (Moon sign)" value={moon.signName} sub={<><Named text={moon.nakshatra} /> · {tr("Pada")} {moon.pada}</>} />
      <Fact term="sidereal-zodiac" label="Sun sign (sidereal)" value={sun.signName} sub={sun.nakshatra} />
      <Fact
        term="vimshottari-dasha"
        label="Current dasha"
        value={now.length ? now.slice(0, 2).map((x) => x.lord).join(" / ") : "—"}
        sub={now[0] ? tr("Mahadasha until {name}", { name: now[0].end.slice(0, 10).replaceAll("-", "\u2011") /* a date never breaks */ }) : undefined}
      />
      <Fact term="tithi" label="Tithi" value={`${p.tithi.paksha} ${p.tithi.name}`} sub={`${p.vara.name}`} />
      <Fact term="panchang-yoga" label="Yoga / Karana" value={p.yoga.name} sub={p.karana.name} />
      <Fact term="mangal-dosha" label="Mangal dosha" value={manglik ? "Present" : "Absent"} sub={tr("Mars in house {marsHouse}", { marsHouse: chart.manglik.marsHouse })} />
      <Fact term="ayanamsa" label="Ayanamsa" value={chart.meta.ayanamsaName} sub={`${chart.meta.ayanamsaValue.toFixed(4)}°`} />
    </div>
  )
}
