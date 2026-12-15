"use client"

import { useState } from "react"
import { TableShell } from "@/components/astro/tables"
import { SEVEN_PLANETS, SIGNS, type SevenPlanet } from "@/lib/astro/constants"
import type { BhavaStrength, PlanetShadbala, Shadbala } from "@/lib/astro/shadbala"
import { HOUSES, PLANET_COLORS, listOf } from "@/lib/viz/planets"
import { extremes, shadbalaTone } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { BarGraph, Bullet, SignedBar, heat } from "./graphs"
import { Panel, PlanetBadge, PlanetName, Segmented, StatTile, TipBody, ToneTag, useTip } from "./kit"
import { useTr } from "@/lib/i18n"

const PARTS: { key: string; name: string; plain: string; of: (x: PlanetShadbala) => number }[] = [
  { key: "sthana", name: "Sthana", plain: "Position: the sign, house type and divisional charts it sits in", of: (x) => x.sthana.total },
  { key: "dig", name: "Dig", plain: "Direction: how near it is to the part of the sky where it is strongest", of: (x) => x.dig },
  { key: "kala", name: "Kala", plain: "Time: day or night, Moon's phase, weekday and hour of birth", of: (x) => x.kala.total },
  { key: "cheshta", name: "Cheshta", plain: "Motion: its speed and retrogression", of: (x) => x.cheshta },
  { key: "naisargika", name: "Naisargika", plain: "Natural: a fixed brightness value, the same in every chart", of: (x) => x.naisargika },
  { key: "drik", name: "Drik", plain: "Aspects: help or harm from other planets looking at it; can be negative", of: (x) => x.drik },
]

const pct = (r: number) => `${Math.round(r * 100)}%`

export function ShadbalaExplorer({ shadbala }: { shadbala: Shadbala }) {
  const tr = useTr()
  const [order, setOrder] = useState<"rank" | "planet">("rank")
  const ranked = [...SEVEN_PLANETS].sort((a, b) => shadbala.planets[b].ratio - shadbala.planets[a].ratio)
  const [planet, setPlanet] = useState<SevenPlanet>(ranked[0])
  const tip = useTip()
  const of = (p: SevenPlanet) => shadbala.planets[p]
  const top = ranked[0]
  const low = ranked[ranked.length - 1]
  const meets = ranked.filter((p) => of(p).ratio >= 1)
  const below = ranked.filter((p) => of(p).ratio < 1)
  const max = Math.max(...SEVEN_PLANETS.flatMap((p) => [of(p).rupas, of(p).required])) * 1.05
  const parts = PARTS.map((part) => ({ ...part, values: SEVEN_PLANETS.map((p) => part.of(of(p))) }))
  const partMax = Math.max(...parts.flatMap((p) => p.values))
  const partMin = Math.min(0, ...parts.flatMap((p) => p.values))
  const sel = of(planet)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Strongest for its need" value={<PlanetName id={top} size={26} />} sub={tr("{ratio} of its minimum", { ratio: pct(of(top).ratio) })} />
        <StatTile label="Furthest behind its need" value={<PlanetName id={low} size={26} />} sub={tr("{ratio} of its minimum", { ratio: pct(of(low).ratio) })} />
        <StatTile label="Meet the BPHS minimum" value={tr("{count} of 7", { count: meets.length })} sub={below.length ? tr("Below it: {below}", { below: listOf(below) }) : "Every planet meets it"} />
      </div>

      <Panel
        title="Strength against what each planet needs"
        note="The bar is the planet's Shadbala in rupas. The dark mark is the minimum BPHS asks of that planet; each has its own. Tap a planet to see what it is made of."
        actions={
          <Segmented
            label="Order"
            value={order}
            onChange={setOrder}
            options={[
              { value: "rank", label: "Strongest first" },
              { value: "planet", label: "Planet order" },
            ]}
          />
        }
      >
        <ul className="space-y-1">
          {(order === "rank" ? ranked : SEVEN_PLANETS).map((p) => {
            const s = of(p)
            return (
              <li key={p}>
                <button
                  type="button"
                  aria-pressed={planet === p}
                  onClick={() => setPlanet(p)}
                  {...tip.on(
                    <TipBody title={p}>
                      <p>{tr("{value} rupas", { value: s.rupas.toFixed(2) })}</p>
                      <p>{tr("Needs {value} rupas", { value: s.required.toFixed(1) })}</p>
                      <p>{s.ratio >= 1 ? tr("{value} above the minimum", { value: pct(s.ratio - 1) }) : tr("{value} below the minimum", { value: pct(1 - s.ratio) })}</p>
                    </TipBody>,
                  )}
                  className={cn(
                    "grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-2xl px-3 py-3 text-left text-sm transition-colors hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 @xl:grid-cols-[112px_minmax(0,1fr)_190px]",
                    planet === p && "bg-amber-50 ring-1 ring-amber-200",
                  )}
                >
                  <span className="font-medium text-gray-900">
                    <PlanetName id={p} size={28} />
                  </span>
                  <span className="order-last col-span-2 @xl:order-none @xl:col-span-1">
                    <Bullet value={s.rupas} target={s.required} max={max} color={PLANET_COLORS[p]} />
                  </span>
                  <span className="flex items-center justify-end gap-2 tabular-nums text-gray-900">
                    {s.rupas.toFixed(2)} / {s.required.toFixed(1)}
                    <ToneTag tone={shadbalaTone(s.ratio)} label={pct(s.ratio)} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <div key={planet} aria-live="polite" className="mt-6 rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/70 to-white p-4 motion-safe:animate-[rise_.3s_ease-out_both] sm:p-5">
          <div className="flex items-center gap-3">
            <PlanetBadge id={planet} size={40} />
            <div>
              <h3 className="font-semibold text-gray-900">{tr("What {planet}'s strength is made of", { planet })}</h3>
              <p className="text-sm text-gray-600">
                {tr("{value} virupas ÷ 60 = {value2} rupas. The scale is the same for all planets.", { value: sel.total.toFixed(1), value2: sel.rupas.toFixed(2) })}
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-3.5">
            {parts.map((part) => {
              const v = part.of(sel)
              return (
                <li key={part.key} className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-3 gap-y-1">
                  <span className="text-sm text-gray-600">
                    <b className="text-gray-900">{tr(part.name)}</b> · {tr(part.plain)}
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums text-gray-900">{v.toFixed(1)}</span>
                  <span className="col-span-2">
                    <SignedBar value={v} min={partMin} max={partMax} color={PLANET_COLORS[planet]} />
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </Panel>

      <Panel title="The six parts side by side" note="Virupas. Each column is shaded on its own, from its lowest to its highest planet, because the six parts are measured on very different scales. Compare down a column.">
        <TableShell>
          <thead className="text-xs text-gray-600">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{tr("Planet")}</th>
              {parts.map((p) => (
                <th key={p.key} className="px-1 py-2 text-center font-medium" title={tr(p.plain)}>
                  {tr(p.name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SEVEN_PLANETS.map((p, i) => (
              <tr key={p}>
                <th scope="row" className="px-3 py-1 text-left font-medium">
                  <PlanetName id={p} size={22} />
                </th>
                {parts.map((part) => {
                  const lo = Math.min(...part.values)
                  const hi = Math.max(...part.values)
                  return (
                    <td key={part.key} className="p-0.5">
                      <span className="flex h-9 min-w-14 items-center justify-center rounded-md font-medium tabular-nums" style={heat(hi === lo ? 0 : ((part.values[i] - lo) / (hi - lo)) * 0.9)}>
                        {part.values[i].toFixed(1)}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </TableShell>
      </Panel>
      {tip.node}
    </div>
  )
}

export function BhavaBalaGraph({ bhavas }: { bhavas: BhavaStrength[] }) {
  const tr = useTr()
  const tip = useTip()
  const [pick, setPick] = useState<number | null>(null)
  const values = bhavas.map((b) => b.rupas)
  const x = extremes(values.map((v) => Number(v.toFixed(2))))
  const b = pick === null ? null : bhavas[pick - 1]
  const name = (i: number) => `${bhavas[i].bhava} (${HOUSES[bhavas[i].bhava - 1].name})`
  return (
    <Panel
      title="Bhava Bala: strength of the twelve houses"
      note={tr("Strongest: house {value} with {max} rupas. Weakest: house {value2} with {min}. This uses Sripati houses, so a house's sign can differ from the whole-sign chart. Requires validation: no reference example has been checked yet.", { value: listOf(x.maxAt.map(name)), max: x.max, value2: listOf(x.minAt.map(name)), min: x.min })}
    >
      <BarGraph
        bars={bhavas.map((h) => ({
          key: h.bhava,
          label: h.bhava,
          sub: tr(SIGNS[h.sign].abbr),
          name: tr("House {bhava}, {label}: {value} rupas", { bhava: h.bhava, label: SIGNS[h.sign].name, value: h.rupas.toFixed(2) }),
          value: h.rupas,
          color: "#C98A0B",
          tip: (
            <TipBody title={tr("House {bhava} · {label}", { bhava: h.bhava, label: SIGNS[h.sign].name })}>
              <p>{tr("{value} rupas", { value: h.rupas.toFixed(2) })}</p>
              <p>{tr(HOUSES[h.bhava - 1].governs)}</p>
            </TipBody>
          ),
        }))}
        max={Math.max(...values) * 1.02}
        line={{ value: values.reduce((s, v) => s + v, 0) / 12, label: tr("Average of this chart {value}", { value: (values.reduce((s, v) => s + v, 0) / 12).toFixed(1) }) }}
        selected={pick}
        onSelect={(k) => setPick((c) => (c === k ? null : Number(k)))}
        tip={tip}
        height={170}
        format={(n) => n.toFixed(1)}
      />
      {b ? (
        <p key={b.bhava} aria-live="polite" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm leading-relaxed text-gray-800 motion-safe:animate-[rise_.3s_ease-out_both]">
          <b className="text-gray-900">
            {tr("House {bhava}, {governs}.", { bhava: b.bhava, governs: HOUSES[b.bhava - 1].governs })}
          </b>{" "}
          {tr("{lord} as lord gives {value} virupas, direction {value2}, aspects {value3}: {value4} in all.", { lord: b.lord, value: b.adhipati.toFixed(1), value2: b.dig.toFixed(1), value3: b.drishti.toFixed(1), value4: b.total.toFixed(1) })}
        </p>
      ) : (
        <p className="mt-4 text-xs text-gray-600">{tr("Tap a bar to see what that house's strength is made of.")}</p>
      )}
      {tip.node}
    </Panel>
  )
}
