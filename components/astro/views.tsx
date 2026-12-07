"use client"

import { useEffect, useMemo, useState } from "react"
import { ChartDiagram } from "@/components/charts/ChartSwitcher"
import { ChartStyleToggle } from "@/components/charts/ChartStyleToggle"
import { astroAPI } from "@/lib/api"
import { SIGNS } from "@/lib/astro/constants"
import { withPratyantardashas } from "@/lib/astro/dasha"
import { formatDms } from "@/lib/astro/math"
import type { TransitReport, Varshaphala } from "@/lib/astro/predictive"
import type { BirthChart } from "@/lib/astro/types"
import { VARGA_NAMES } from "@/lib/astro/varga"
import { BirthSummary, ChartLoading, WithChart } from "./chart-guard"
import { AshtakavargaTable, DashaTable, HouseTable, PanchangCard, PlanetTable, TableShell } from "./tables"

function PageFrame({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">{title}</h1>
        {intro && <p className="mt-2 max-w-3xl text-gray-600">{intro}</p>}
        <div className="mt-8 space-y-8">{children}</div>
      </div>
    </main>
  )
}

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {note && <p className="text-sm text-gray-500">{note}</p>}
      {children}
    </section>
  )
}

const th = "px-3 py-2 text-left font-medium text-gray-600"
const td = "px-3 py-2"

// ---------------------------------------------------------------- Charts

export function PlanetsView() {
  return (
    <PageFrame title="Planetary Positions" intro="Sidereal positions of the grahas at birth with nakshatra, dignity, retrogression and combustion.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <PlanetTable chart={chart} />
            <Section title="Panchang at birth">
              <PanchangCard chart={chart} />
            </Section>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

const HOUSE_MEANINGS = [
  "Lagna — self, body, personality",
  "Dhana — wealth, family, speech",
  "Sahaja — siblings, courage, communication",
  "Sukha — mother, home, property, comforts",
  "Putra — children, intelligence, creativity",
  "Ripu — health, enemies, service, debts",
  "Kalatra — marriage, partnerships",
  "Ayu — longevity, transformation, hidden matters",
  "Bhagya — fortune, father, dharma, teachers",
  "Karma — career, status, actions",
  "Labha — gains, income, friends, aspirations",
  "Vyaya — losses, expenses, foreign lands, moksha",
]

export function HousesView() {
  return (
    <PageFrame title="House Report" intro="Whole-sign houses from the Lagna: sign, lord, where the lord sits, occupants and Sarvashtakavarga strength.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <HouseTable chart={chart} />
            <Section title="What each house governs">
              <ul className="grid gap-2 text-sm text-gray-700 sm:grid-cols-2">
                {HOUSE_MEANINGS.map((m, i) => (
                  <li key={i} className="rounded-lg bg-gray-50 px-3 py-2">
                    <span className="font-semibold">{i + 1}.</span> {m}
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function AspectsView() {
  return (
    <PageFrame title="Aspects & Conjunctions" intro="Parashari graha drishti: every planet aspects the 7th sign from itself; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th, and the nodes the 5th and 9th.">
      <WithChart>
        {(chart) => {
          const conj = chart.houses.filter((h) => h.planets.length > 1)
          return (
            <>
              <BirthSummary chart={chart} />
              <Section title="Conjunctions (same sign)">
                {conj.length ? (
                  <ul className="space-y-2 text-sm">
                    {conj.map((h) => (
                      <li key={h.house} className="rounded-lg bg-yellow-50/60 px-3 py-2">
                        <span className="font-medium">{h.planets.join(" + ")}</span> in {h.signName} (house {h.house})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500">No two planets share a sign.</p>
                )}
              </Section>
              <Section title="Planetary aspects">
                <TableShell>
                  <thead className="bg-gray-50">
                    <tr>
                      <th className={th}>Planet</th>
                      <th className={th}>Aspect</th>
                      <th className={th}>Sign aspected</th>
                      <th className={th}>House</th>
                      <th className={th}>Planets aspected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chart.aspects.map((a, i) => (
                      <tr key={i} className="border-t border-gray-100">
                        <td className={`${td} font-medium`}>{a.from}</td>
                        <td className={td}>{a.distance}th</td>
                        <td className={td}>{SIGNS[a.toSign].name}</td>
                        <td className={td}>{a.toHouse}</td>
                        <td className={td}>{a.planets.join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableShell>
              </Section>
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

export function YogasView() {
  return (
    <PageFrame title="Yogas & Doshas" intro="Classical combinations detected in the birth chart.">
      <WithChart>
        {(chart) => {
          const present = chart.yogas.filter((y) => y.present)
          const absent = chart.yogas.filter((y) => !y.present)
          const m = chart.manglik
          return (
            <>
              <BirthSummary chart={chart} />
              <Section title={`Present (${present.length})`}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {present.map((y) => (
                    <div key={y.name} className={`rounded-xl border p-4 ${y.category === "dosha" ? "border-red-200 bg-red-50/50" : "border-green-200 bg-green-50/50"}`}>
                      <p className="font-semibold text-gray-900">{y.name}</p>
                      <p className="mt-1 text-sm text-gray-700">{y.description}</p>
                      {y.planets.length > 0 && <p className="mt-2 text-xs text-gray-500">Planets: {y.planets.join(", ")}</p>}
                    </div>
                  ))}
                </div>
              </Section>
              <Section title="Mangal (Kuja) dosha">
                <p className="text-sm text-gray-700">
                  Mars is in house {m.marsHouse} from the Lagna. From Lagna: <b>{m.fromLagna ? "yes" : "no"}</b> · from Moon: <b>{m.fromMoon ? "yes" : "no"}</b> · from Venus:{" "}
                  <b>{m.fromVenus ? "yes" : "no"}</b>
                </p>
              </Section>
              <Section title="Not present">
                <p className="text-sm text-gray-500">{absent.map((y) => y.name).join(", ")}</p>
              </Section>
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

// ---------------------------------------------------------------- Dashas

function VimshottariTable({ chart }: { chart: BirthChart }) {
  // Stored charts carry two levels; pratyantardashas are derived here on demand.
  const periods = useMemo(() => withPratyantardashas(chart.dashas.vimshottari.periods), [chart])
  return <DashaTable periods={periods} />
}

export function VimshottariView() {
  return (
    <PageFrame title="Vimshottari Dasha" intro="120-year cycle from the Moon's nakshatra. Expand a mahadasha for antardashas and pratyantardashas.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              Birth nakshatra <b>{chart.panchang.nakshatra.name}</b> (lord {chart.panchang.nakshatra.lord}); balance of {chart.dashas.vimshottari.periods[0].lord} dasha at birth:{" "}
              <b>{chart.dashas.vimshottari.balanceYears.toFixed(2)} years</b>.
            </p>
            <VimshottariTable chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function YoginiView() {
  return (
    <PageFrame title="Yogini Dasha" intro="36-year cycle of the eight yoginis, starting from (birth nakshatra + 3) mod 8.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              Balance of {chart.dashas.yogini.periods[0].lord} at birth: <b>{chart.dashas.yogini.balanceYears.toFixed(2)} years</b>.
            </p>
            <DashaTable periods={chart.dashas.yogini.periods} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function CharaView() {
  return (
    <PageFrame title="Chara Dasha (Jaimini)" intro="Sign-based dasha (K.N. Rao method). Period lengths count from each sign to its lord; direction is set by the 9th house from the Lagna.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              Dasha order runs <b>{chart.dashas.chara.direction}</b> from {chart.ascendant.signName}.
            </p>
            <DashaTable periods={chart.dashas.chara.periods} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function DashaOverviewView() {
  return (
    <PageFrame title="All Dasha Overview" intro="The periods currently running in each dasha system.">
      <WithChart>
        {(chart) => {
          const now = new Date().toISOString()
          const systems = [
            { name: "Vimshottari", href: "/dasha/vimshottari", periods: chart.dashas.vimshottari.periods },
            { name: "Yogini", href: "/dasha/yogini", periods: chart.dashas.yogini.periods },
            { name: "Chara (Jaimini)", href: "/dasha/chara", periods: chart.dashas.chara.periods },
          ]
          return (
            <>
              <BirthSummary chart={chart} />
              <div className="grid gap-4 md:grid-cols-3">
                {systems.map((s) => {
                  const md = s.periods.find((p) => p.start <= now && now < p.end)
                  const ad = md?.sub?.find((p) => p.start <= now && now < p.end)
                  return (
                    <a key={s.name} href={s.href} className="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-yellow-300 hover:shadow">
                      <p className="text-sm font-medium text-gray-500">{s.name}</p>
                      <p className="mt-1 text-lg font-semibold text-gray-900">{md ? `${md.lord}${ad ? ` / ${ad.lord}` : ""}` : "—"}</p>
                      {md && (
                        <p className="text-xs text-gray-500">
                          {md.start.slice(0, 10)} → {md.end.slice(0, 10)}
                        </p>
                      )}
                    </a>
                  )
                })}
              </div>
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

export function VarshphalView() {
  return (
    <PageFrame title="Varshphal (Annual Chart)" intro="Tajika solar-return chart: cast for the moment the sidereal Sun returns to its natal degree each year.">
      <WithChart>{(chart) => <VarshphalContent chart={chart} />}</WithChart>
    </PageFrame>
  )
}

function VarshphalContent({ chart }: { chart: BirthChart }) {
  const birthYear = Number(chart.input.date.slice(0, 4))
  const [year, setYear] = useState(() => Math.max(birthYear, new Date().getFullYear()))
  const [data, setData] = useState<Varshaphala | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [style, setStyle] = useState<"north" | "south">("north")

  useEffect(() => {
    let cancelled = false
    setData(null)
    setError(null)
    astroAPI
      .varshaphala(chart.input, year, { ayanamsa: chart.meta.ayanamsa, nodeType: chart.meta.nodeType })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [chart, year])

  return (
    <>
      <BirthSummary chart={chart} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600" htmlFor="vy">
          Year
        </label>
        <input
          id="vy"
          type="number"
          className="w-28 rounded border px-2 py-1"
          min={birthYear}
          max={birthYear + 120}
          value={year}
          onChange={(e) => setYear(Number(e.target.value) || year)}
        />
        <ChartStyleToggle currentStyle={style} onToggle={setStyle} />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <ChartLoading />}
      {data && (
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="flex justify-center">
            <ChartDiagram chart={data.chart} style={style} />
          </div>
          <div className="space-y-4">
            <TableShell>
              <tbody>
                {[
                  ["Varsha pravesh", `${data.praveshLocal} (${data.chart.input.place.timezone})`],
                  ["Age completed", String(data.age)],
                  ["Varsha lagna", `${data.chart.ascendant.signName} ${formatDms(data.chart.ascendant.degree, false)}`],
                  ["Muntha", `${data.muntha.signName} (house ${data.muntha.house}, lord ${data.muntha.lord})`],
                ].map(([k, v]) => (
                  <tr key={k} className="border-t border-gray-100 first:border-t-0">
                    <td className={`${td} w-40 font-medium text-gray-600`}>{k}</td>
                    <td className={td}>{v}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <h3 className="font-semibold text-gray-900">Mudda dasha</h3>
            <DashaTable periods={data.muddaDasha} />
          </div>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Calculations

export function AshtakavargaView() {
  return (
    <PageFrame
      title="Ashtakavarga"
      intro="Bhinnashtakavarga bindus of each planet by sign, and the Sarvashtakavarga total. Signs with 28+ bindus are strong for transits; below 25 are weak."
    >
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <AshtakavargaTable chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

const SAPTAVARGA = [1, 2, 3, 7, 9, 12, 30] as const

export function SaptavargaView() {
  return (
    <PageFrame title="Saptavarga" intro="Placement of each planet in the seven principal divisional charts (D1, D2, D3, D7, D9, D12, D30).">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>Planet</th>
                  {SAPTAVARGA.map((d) => (
                    <th key={d} className={th} title={VARGA_NAMES[d].signifies}>
                      D{d} {VARGA_NAMES[d].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-gray-100 bg-yellow-50/40">
                  <td className={`${td} font-medium`}>Ascendant</td>
                  {SAPTAVARGA.map((d) => (
                    <td key={d} className={td}>
                      {SIGNS[chart.vargas[`D${d}`].ascendantSign].name}
                    </td>
                  ))}
                </tr>
                {chart.planets.map((p) => (
                  <tr key={p.id} className="border-t border-gray-100">
                    <td className={`${td} font-medium`}>{p.id}</td>
                    {SAPTAVARGA.map((d) => {
                      const s = chart.vargas[`D${d}`].planets[p.id]
                      return (
                        <td key={d} className={`${td} ${d !== 1 && s === p.sign ? "font-semibold text-yellow-800" : ""}`}>
                          {SIGNS[s].name}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <p className="text-xs text-gray-500">Highlighted cells are vargottama (same sign as in D1).</p>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function ShadowPlanetsView() {
  return (
    <PageFrame
      title="Shadow Planets (Upagrahas)"
      intro="Sun-based aprakasha grahas (Dhuma, Vyatipata, Parivesha, Indrachapa, Upaketu) and the time-based Gulika and Mandi."
    >
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>Upagraha</th>
                  <th className={th}>Sign</th>
                  <th className={th}>Degree</th>
                  <th className={th}>Nakshatra</th>
                  <th className={th}>House</th>
                </tr>
              </thead>
              <tbody>
                {chart.upagrahas.map((u) => (
                  <tr key={u.name} className="border-t border-gray-100">
                    <td className={`${td} font-medium`}>{u.name}</td>
                    <td className={td}>{u.position.signName}</td>
                    <td className={`${td} tabular-nums`}>{formatDms(u.position.degree)}</td>
                    <td className={td}>
                      {u.position.nakshatra} ({u.position.pada})
                    </td>
                    <td className={td}>{u.house}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <p className="text-xs text-gray-500">Gulika is the ascendant at the start of Saturn&apos;s portion of the day/night of birth; Mandi at its middle.</p>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function TransitsView() {
  return (
    <PageFrame title="Transits (Gochara)" intro="Current sidereal positions of the planets counted from your natal Lagna and Moon sign.">
      <WithChart>{(chart) => <TransitsContent chart={chart} />}</WithChart>
    </PageFrame>
  )
}

function TransitsContent({ chart }: { chart: BirthChart }) {
  const [data, setData] = useState<TransitReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    astroAPI
      .transits(chart.input, { ayanamsa: chart.meta.ayanamsa, nodeType: chart.meta.nodeType })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [chart])

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!data) return <ChartLoading />
  const sav = chart.ashtakavarga.sav
  return (
    <>
      <BirthSummary chart={chart} />
      <div className="flex flex-wrap gap-3 text-sm">
        <span className={`rounded-full px-3 py-1 ${data.sadeSati.active ? "bg-orange-100 text-orange-800" : "bg-gray-100 text-gray-700"}`}>
          Sade Sati: {data.sadeSati.active ? `active (${data.sadeSati.phase} phase)` : "not active"}
        </span>
        {data.kantakaShani && <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-800">Kantaka Shani (Saturn 4th from Moon)</span>}
        {data.ashtamaShani && <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">Ashtama Shani (Saturn 8th from Moon)</span>}
      </div>
      <TableShell>
        <thead className="bg-gray-50">
          <tr>
            <th className={th}>Planet</th>
            <th className={th}>Transit sign</th>
            <th className={th}>Degree</th>
            <th className={th}>Nakshatra</th>
            <th className={th}>From Lagna</th>
            <th className={th}>From Moon</th>
            <th className={th}>SAV of sign</th>
          </tr>
        </thead>
        <tbody>
          {data.planets.map((p) => (
            <tr key={p.id} className="border-t border-gray-100">
              <td className={`${td} font-medium`}>
                {p.id}
                {p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? " (R)" : ""}
              </td>
              <td className={td}>{p.signName}</td>
              <td className={`${td} tabular-nums`}>{formatDms(p.degree, false)}</td>
              <td className={td}>{p.nakshatra}</td>
              <td className={td}>{p.houseFromLagna}</td>
              <td className={td}>{p.houseFromMoon}</td>
              <td className={`${td} tabular-nums`}>{sav[p.sign]}</td>
            </tr>
          ))}
        </tbody>
      </TableShell>
      <p className="text-xs text-gray-500">As of {new Date(data.at).toLocaleString()}</p>
    </>
  )
}
