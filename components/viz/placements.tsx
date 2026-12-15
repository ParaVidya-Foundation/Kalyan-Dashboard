"use client"

import { useState } from "react"
import { TableShell } from "@/components/astro/tables"
import { PLANET_IDS, PLANET_SANSKRIT, SEVEN_PLANETS, SIGNS, type PlanetId } from "@/lib/astro/constants"
import { formatDms } from "@/lib/astro/math"
import type { BirthChart } from "@/lib/astro/types"
import { VARGA_DIVISIONS, VARGA_NAMES } from "@/lib/astro/varga"
import { HOUSES, PLANET_COLORS, listOf, ordinal, tint } from "@/lib/viz/planets"
import { houseIn, moonPhase, placementOf, savTone, signDignity, type SignDignity } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { Bullet } from "./graphs"
import { DignityTag, planetStates } from "./kundli-explorer"
import { Legend, Panel, PlanetBadge, PlanetName, Segmented, TONE, ToneTag } from "./kit"
import { dateTime, Tx, useTr } from "@/lib/i18n"

// ---------------------------------------------------------------- Planets

export function PlanetCards({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  return (
    <ul className="grid gap-4 @lg:grid-cols-2 @4xl:grid-cols-3">
      {chart.planets.map((p) => (
        <li key={p.id} className="rounded-2xl border border-gray-200/70 bg-white p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(80,50,0,0.4)]" style={{ borderTop: `3px solid ${PLANET_COLORS[p.id]}` }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <PlanetBadge id={p.id} size={38} />
              <div>
                <p className="font-semibold text-gray-900">{tr(p.id)}</p>
                {tr(p.id) === p.id && <p className="text-xs text-gray-600">{PLANET_SANSKRIT[p.id]}</p>}
              </div>
            </div>
            <DignityTag dignity={p.dignity} />
          </div>
          <p className="mt-3 font-medium text-gray-900">
            {tr(p.signName)} <span className="font-normal text-gray-700">{tr("· house {house}", { house: p.house })}</span>
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="relative h-1.5 flex-1 rounded-full bg-gray-100" aria-hidden>
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(p.degree / 30) * 100}%`, backgroundColor: PLANET_COLORS[p.id] }} />
            </span>
            <span className="text-xs tabular-nums text-gray-700">{tr("{degree} of 30°", { degree: formatDms(p.degree, false) })}</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-sm text-gray-700">
            <span>{tr(p.nakshatra)}</span>
            <span className="inline-flex items-center gap-1.5 text-xs">
              {tr("Pada {pada}", { pada: p.pada })}
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className="h-1.5 w-3.5 rounded-full" style={{ backgroundColor: n === p.pada ? PLANET_COLORS[p.id] : "#E5E7EB" }} />
                ))}
              </span>
            </span>
          </div>
          {planetStates(p).length > 0 && (
            <div className="mt-3 flex gap-1.5">
              {planetStates(p).map((s) => (
                <span key={s} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                  {tr(s)}
                </span>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------- Houses

export function HouseCards({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const { sav } = chart.ashtakavarga
  const max = Math.max(40, ...sav)
  return (
    <ul className="grid gap-4 @lg:grid-cols-2 @4xl:grid-cols-3">
      {chart.houses.map((h) => {
        const tone = savTone(sav[h.sign])
        return (
          <li key={h.house} className="flex flex-col rounded-2xl border border-gray-200/70 bg-white p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(80,50,0,0.4)]">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-amber-200 text-lg font-bold text-amber-950">{h.house}</span>
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">
                  {tr(HOUSES[h.house - 1].name)} <span className="font-normal text-gray-700">· {tr(h.signName)}</span>
                </p>
                <p className="text-xs leading-relaxed text-gray-600">{tr(HOUSES[h.house - 1].governs)}</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-700">
              <Tx k="Lord {lord} sits in house {lordHouse}" v={{ lord: <b className="text-gray-900">{tr(h.lord)}</b>, lordHouse: h.lordHouse }} />
            </p>
            <div className="mt-2 flex min-h-7 flex-wrap items-center gap-1.5">{h.planets.length ? h.planets.map((p) => <PlanetName key={p} id={p} size={24} />) : <span className="text-sm text-gray-500">{tr("No planets")}</span>}</div>
            <div className="mt-auto flex items-center gap-3 pt-3">
              <Bullet value={sav[h.sign]} max={max} color={TONE[tone].fill} />
              <ToneTag tone={tone} label={tr("{value} bindus", { value: sav[h.sign] })} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------- Aspects

/** Who looks at which house: one row per planet, one column per house. */
export function AspectGrid({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const placement = placementOf(chart, 1)!
  const received = Array.from({ length: 12 }, (_, i) => chart.aspects.filter((a) => a.toHouse === i + 1).length)
  const most = Math.max(...received)
  const busiest = received.flatMap((n, i) => (n === most ? [i + 1] : []))
  return (
    <Panel title="Aspect grid" note={busiest.length === 1 ? tr("Read across for what a planet aspects, down for what reaches a house. House {house} receives the most aspects ({most}).", { house: busiest[0], most }) : tr("Read across for what a planet aspects, down for what reaches a house. Houses {houses} receive the most aspects ({most} each).", { houses: listOf(busiest), most })}>
      <TableShell>
        <thead>
          <tr className="text-xs text-gray-600">
            <th className="px-3 py-2 text-left font-medium">{tr("Planet")}</th>
            {chart.houses.map((h) => (
              <th key={h.house} className="min-w-10 px-0.5 py-2 text-center font-semibold text-gray-900">
                {h.house}
                <span className="block text-[11px] font-normal text-gray-600">{tr(SIGNS[h.sign].abbr)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLANET_IDS.map((id) => {
            const own = houseIn(placement, placement.signs[id])
            return (
              <tr key={id}>
                <th scope="row" className="px-3 py-1 text-left font-medium">
                  <PlanetName id={id} size={22} />
                </th>
                {chart.houses.map((h) => {
                  const a = chart.aspects.find((x) => x.from === id && x.toHouse === h.house)
                  return (
                    <td key={h.house} className="p-0.5">
                      <span
                        className="flex h-9 items-center justify-center rounded-md text-xs font-semibold text-gray-900"
                        style={own === h.house ? { boxShadow: `inset 0 0 0 2px ${PLANET_COLORS[id]}` } : { backgroundColor: a ? tint(PLANET_COLORS[id], 0.24) : "#FAFAF9" }}
                        title={own === h.house ? tr("{id} sits here", { id }) : a ? tr("{id}: {distance} aspect to house {house}{value}", { id, distance: ordinal(a.distance), house: h.house, value: a.planets.length ? ` (${a.planets.map((p) => tr(p)).join(", ")})` : "" }) : undefined}
                      >
                        {own === h.house ? tr("Sits") : a ? tr(ordinal(a.distance)) : ""}
                      </span>
                    </td>
                  )
                })}
              </tr>
            )
          })}
          <tr className="border-t border-gray-200">
            <th scope="row" className="px-3 py-2 text-left text-xs font-medium text-gray-600">
              {tr("Aspects received")}
            </th>
            {received.map((n, i) => (
              <td key={i} className="text-center text-sm font-semibold tabular-nums text-gray-900">
                {n}
              </td>
            ))}
          </tr>
        </tbody>
      </TableShell>
      <p className="mt-3 text-xs text-gray-600">{tr("Outlined: the planet's own house. Shaded: an aspect, with its count from the planet (7th, 4th, 8th and so on).")}</p>
    </Panel>
  )
}

// ---------------------------------------------------------------- Divisional charts

const DIGNITY_FILL: Record<SignDignity, { label: string; bg: string; mark: string }> = {
  exalted: { label: "Exalted", bg: "#B7E4CF", mark: "▲" },
  own: { label: "Own sign", bg: "#D5EFEA", mark: "●" },
  friend: { label: "Friend's sign", bg: "#E3EFFA", mark: "" },
  neutral: { label: "Neutral sign", bg: "#F3F4F6", mark: "" },
  enemy: { label: "Enemy's sign", bg: "#FCE9D6", mark: "" },
  debilitated: { label: "Debilitated", bg: "#F8D2D8", mark: "▼" },
}

const SAPTAVARGA = [1, 2, 3, 7, 9, 12, 30] as const

/** The sign of every planet across divisional charts, shaded by its dignity in that sign. */
export function VargaGrid({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const [set, setSet] = useState<"7" | "all">("7")
  const divisions = (set === "7" ? SAPTAVARGA : VARGA_DIVISIONS).filter((d) => chart.vargas[`D${d}`])
  const strong = SEVEN_PLANETS.map((id) => ({ id, n: divisions.filter((d) => ["exalted", "own"].includes(signDignity(id, chart.vargas[`D${d}`].planets[id]) ?? "")).length })).sort((a, b) => b.n - a.n)
  const best = strong.filter((s) => s.n === strong[0].n)
  const cell = (id: PlanetId, d: number) => {
    const s = chart.vargas[`D${d}`].planets[id]
    return { s, dignity: signDignity(id, s), vargottama: d === 9 && s === chart.vargas.D1?.planets[id] }
  }
  return (
    <Panel
      title="Dignity across the divisional charts"
      note={strong[0].n > 0 ? (best.length === 1 ? tr("{planet} is exalted or in its own sign in {n} of these {count} charts, the most here.", { planet: best[0].id, n: strong[0].n, count: divisions.length }) : tr("{planets} are each exalted or in their own sign in {n} of these {count} charts, the most here.", { planets: listOf(best.map((b) => b.id)), n: strong[0].n, count: divisions.length })) : tr("No planet is exalted or in its own sign in these {count} charts.", { count: divisions.length })}
      actions={
        <Segmented
          label="Charts shown"
          value={set}
          onChange={setSet}
          options={[
            { value: "7", label: "Seven (Saptavarga)" },
            { value: "all", label: "All sixteen" },
          ]}
        />
      }
    >
      <TableShell>
        <thead>
          <tr className="text-xs text-gray-600">
            <th className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium">{tr("Planet")}</th>
            {divisions.map((d) => (
              <th key={d} className="min-w-[92px] px-1 py-2 text-center font-semibold text-gray-900" title={tr(VARGA_NAMES[d].signifies)}>
                D{d}
                <span className="block text-[11px] font-normal text-gray-600">{tr(VARGA_NAMES[d].name)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-1 text-left font-medium">
              {tr("Ascendant")}
            </th>
            {divisions.map((d) => (
              <td key={d} className="p-0.5">
                <span className="flex h-11 items-center justify-center rounded-md bg-amber-50 text-xs font-medium text-gray-900">{tr(SIGNS[chart.vargas[`D${d}`].ascendantSign].name)}</span>
              </td>
            ))}
          </tr>
          {chart.planets.map((p) => (
            <tr key={p.id}>
              <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-1 text-left font-medium">
                <PlanetName id={p.id} size={22} />
              </th>
              {divisions.map((d) => {
                const c = cell(p.id, d)
                const f = c.dignity ? DIGNITY_FILL[c.dignity] : { label: "", bg: "#FAFAF9", mark: "" }
                return (
                  <td key={d} className="p-0.5">
                    <span className={cn("flex h-11 flex-col items-center justify-center rounded-md text-xs font-medium leading-tight text-gray-900", c.vargottama && "ring-2 ring-inset ring-amber-500")} style={{ backgroundColor: f.bg }} title={tr(f.label)}>
                      <span>
                        {f.mark && <span aria-hidden>{tr(f.mark)} </span>}
                        {tr(SIGNS[c.s].name)}
                      </span>
                      {c.vargottama && <span className="text-[10px] font-semibold text-amber-900">{tr("Vargottama")}</span>}
                      {f.label && <span className="sr-only">{tr(f.label)}</span>}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </TableShell>
      <div className="mt-4 space-y-2">
        <Legend items={Object.values(DIGNITY_FILL).map((f) => ({ color: f.bg, label: `${f.mark} ${tr(f.label)}`.trim() }))} />
        <p className="text-xs text-gray-600">{tr("Dignity here is by sign and natural friendship only; degrees (moolatrikona, exact exaltation) are not used in divisional charts. Vargottama: the planet is in the same sign in D1 and D9.")}</p>
      </div>
    </Panel>
  )
}

// ---------------------------------------------------------------- Panchang at birth

export function MoonDisc({ angle, size = 120 }: { angle: number; size?: number }) {
  // The terminator is half an ellipse whose width follows the cosine of the Moon's distance from the Sun.
  const r = 50
  const k = Math.cos((angle * Math.PI) / 180)
  const waxing = angle < 180
  const lit = `M0,${-r}A${r},${r} 0 0 ${waxing ? 1 : 0} 0,${r}A${Math.abs(k) * r},${r} 0 0 ${waxing === k > 0 ? 0 : 1} 0,${-r}Z`
  return (
    <svg viewBox="-56 -56 112 112" width={size} height={size} aria-hidden className="shrink-0 drop-shadow-[0_8px_18px_rgba(60,60,90,0.35)]">
      <circle r={r} fill="#312E4A" />
      <path d={lit} fill="#FDF6DC" />
      <circle r={r} fill="none" stroke="#B8860B" strokeOpacity="0.5" strokeWidth="1.5" />
    </svg>
  )
}

function LimbBar({ label, name, share, detail, color }: { label: string; name: string; share: number | null; detail?: string; color: string }) {
  const tr = useTr()
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span>
          <span className="text-gray-600">{tr(label)}</span> <b className="text-gray-900">{tr(name)}</b>
        </span>
        {share !== null && <span className="shrink-0 text-xs tabular-nums text-gray-700">{tr("{value}% passed", { value: Math.round(share * 100) })}</span>}
      </div>
      {share !== null && <Bullet value={share} max={1} color={color} />}
      {detail && <p className="mt-1 text-xs text-gray-600">{tr(detail)}</p>}
    </div>
  )
}

/** The five limbs at birth, with how far each had run. */
export function PanchangVisual({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const p = chart.panchang
  const { angle, lit } = moonPhase(chart)
  const tz = chart.input.place.timezone
  const at = (iso: string) => dateTime("en-IN", { timeZone: tz, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso))
  const time = (iso: string | null) => (iso ? dateTime("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "—")
  const birth = Date.parse(chart.meta.utc)
  const shareOf = (l: { start?: string; end?: string }) => (l.start && l.end ? Math.min(1, Math.max(0, (birth - Date.parse(l.start)) / (Date.parse(l.end) - Date.parse(l.start)))) : null)
  const when = (l: { start?: string; end?: string }) => (l.start && l.end ? tr("{start} to {end}", { start: at(l.start), end: at(l.end) }) : undefined)
  return (
    <Panel title="Panchang at birth" note="The five limbs of the day, and how much of each had passed at the moment of birth.">
      <div className="grid gap-6 @xl:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex items-center gap-4 @xl:w-44 @xl:flex-col @xl:text-center">
          <MoonDisc angle={angle} />
          <div>
            <p className="font-semibold text-gray-900">
              {tr(p.tithi.paksha)} {tr(p.tithi.name)}
            </p>
            <p className="text-sm text-gray-600">
              {tr("{value}% of the Moon lit, {phase}", { value: Math.round(lit * 100), phase: angle < 180 ? "waxing" : "waning" })}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {tr(p.vara.name)} <span className="text-gray-600">{tr("(lord {lord})", { lord: p.vara.lord })}</span>
            </p>
            <p className="text-sm text-gray-700">
              {tr("Sun {sunrise} to {sunset}", { sunrise: time(p.sunrise), sunset: time(p.sunset) })}
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <LimbBar label="Tithi" name={`${p.tithi.paksha} ${p.tithi.name}`} share={p.tithi.elapsed} detail={when(p.tithi)} color="#C98A0B" />
          <LimbBar label="Nakshatra" name={tr("{label}, pada {pada} (lord {lord})", { label: p.nakshatra.name, pada: p.nakshatra.pada, lord: p.nakshatra.lord })} share={p.nakshatra.elapsed} detail={when(p.nakshatra)} color={PLANET_COLORS.Moon} />
          <LimbBar label="Yoga" name={p.yoga.name} share={shareOf(p.yoga)} detail={when(p.yoga)} color={PLANET_COLORS.Jupiter} />
          <LimbBar label="Karana" name={p.karana.name} share={shareOf(p.karana)} detail={when(p.karana)} color={PLANET_COLORS.Mercury} />
        </div>
      </div>
    </Panel>
  )
}
