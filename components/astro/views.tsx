"use client"

import { useEffect, useState } from "react"
import { ChartDiagram } from "@/components/charts/ChartSwitcher"
import { usePreferences } from "@/components/auth/auth-provider"
import { ChartStyleToggle } from "@/components/charts/ChartStyleToggle"
import { astroAPI } from "@/lib/api"
import { SEVEN_PLANETS, SIGNS } from "@/lib/astro/constants"
import { DASHA_YEARS, VIMSHOTTARI_LEVELS, VIMSHOTTARI_MAX_DEPTH, vimshottariChildren } from "@/lib/astro/dasha"
import { formatDms } from "@/lib/astro/math"
import type { TransitReport, Varshaphala } from "@/lib/astro/predictive"
import type { PredictionReport } from "@/lib/astro/prediction/engine"
import type { BirthChart } from "@/lib/astro/types"
import { VARGA_NAMES } from "@/lib/astro/varga"
import { BirthSummary, ChartLoading, WithChart } from "./chart-guard"
import { AshtakavargaTable, DashaTable, HouseTable, PanchangCard, PlanetTable, PrastarakaTable, ShodhanaTable, TableShell } from "./tables"

function PageFrame({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{title}</h1>
        {intro && <p className="mt-2 max-w-3xl text-gray-600">{intro}</p>}
        <div className="mt-8 space-y-8">{children}</div>
      </div>
    </section>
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
            {chart.bhavaChalit && <BhavaChalitTable chart={chart} />}
            {chart.arudhas && (
              <Section
                title="Arudha padas"
                note="BPHS ch. 29–30: count from the house to its lord, then as many signs again; a pada falling in the house or the 7th from it moves to the 10th or 4th. Scorpio and Aquarius use Mars and Saturn."
              >
                <TableShell>
                  <thead className="bg-gray-50">
                    <tr>
                      <th className={th}>Pada</th>
                      <th className={th}>Name</th>
                      <th className={th}>Sign</th>
                      <th className={th}>House from Lagna</th>
                      <th className={th}>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chart.arudhas.map((a) => (
                      <tr key={a.label} className="border-t border-gray-100">
                        <td className={`${td} font-medium`}>{a.label}</td>
                        <td className={td}>{a.name}</td>
                        <td className={td}>{a.signName}</td>
                        <td className={td}>{a.houseFromLagna}</td>
                        <td className={`${td} text-gray-500`}>
                          {a.exception === "same-house" ? "Fell in its own house: 10th taken" : a.exception === "seventh-house" ? "Fell in the 7th: 4th taken" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableShell>
              </Section>
            )}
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

const signDegree = (lon: number) => `${SIGNS[Math.floor(lon / 30) % 12].name} ${formatDms(lon % 30, false)}`

function BhavaChalitTable({ chart }: { chart: BirthChart }) {
  const bc = chart.bhavaChalit!
  return (
    <Section
      title="Bhava Chalit (Sripati)"
      note="Unequal bhavas: the Lagna and MC are the 1st and 10th bhava madhyas, each quadrant is divided in three, and a bhava runs from the sandhi midway to the previous madhya. A planet can sit in a different bhava here than in the whole-sign table above."
    >
      <TableShell>
        <thead className="bg-gray-50">
          <tr>
            <th className={th}>Bhava</th>
            <th className={th}>Begins (sandhi)</th>
            <th className={th}>Madhya</th>
            <th className={th}>Planets</th>
          </tr>
        </thead>
        <tbody>
          {bc.madhya.map((m, i) => (
            <tr key={i} className="border-t border-gray-100">
              <td className={`${td} font-medium`}>{i + 1}</td>
              <td className={`${td} tabular-nums`}>{signDegree(bc.sandhi[i])}</td>
              <td className={`${td} tabular-nums`}>{signDegree(m)}</td>
              <td className={td}>
                {chart.planets
                  .filter((p) => bc.planets[p.id] === i + 1)
                  .map((p) => p.id)
                  .join(", ") || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </TableShell>
    </Section>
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

function YogaDetails({ yoga }: { yoga: BirthChart["yogas"][number] }) {
  if (!yoga.rule) return null
  return (
    <details className="mt-2 text-xs text-gray-600">
      <summary className="cursor-pointer text-gray-500">Rule and evidence</summary>
      <p className="mt-1">
        <span className="font-medium">Rule:</span> {yoga.rule}
      </p>
      <p className="mt-1">
        <span className="font-medium">Source:</span> {yoga.source ?? "none checked"}
      </p>
      {yoga.evidence && yoga.evidence.length > 0 && (
        <ul className="mt-1 list-disc pl-4">
          {yoga.evidence.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </details>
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
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-gray-900">{y.name}</p>
                        {y.status && (
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${y.status === "checked" ? "bg-gray-100 text-gray-600" : "bg-amber-100 text-amber-800"}`}>
                            {y.status === "checked" ? "Rule checked" : "Requires validation"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-gray-700">{y.description}</p>
                      {y.planets.length > 0 && <p className="mt-2 text-xs text-gray-500">Planets: {y.planets.join(", ")}</p>}
                      <YogaDetails yoga={y} />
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
                <p className="text-sm text-gray-500">{absent.map((y) => (y.cancellation ? `${y.name} (cancelled: ${y.cancellation})` : y.name)).join(", ")}</p>
              </Section>
              {chart.yogas.some((y) => y.rule) ? (
                <p className="text-xs text-gray-500">
                  Houses are whole signs. Benefics: Jupiter, Venus, the waxing Moon and Mercury unless it shares a sign with a malefic (Phaladeepika 2.27). Sources are Phaladeepika
                  (tr. V. Subrahmanya Sastri) chapter.verse; rules without a checked source are marked “Requires validation”. Strength and timing are not assessed.
                </p>
              ) : (
                <p className="text-xs text-gray-500">This chart was saved with an older engine: generate it again to see the rule, source and evidence for each yoga.</p>
              )}
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

// ---------------------------------------------------------------- Dashas

/** The dasha year a chart was calculated with (charts before engine 1.4.0 always used the Julian year). */
function DashaYearNote({ chart }: { chart: BirthChart }) {
  return <p className="text-xs text-gray-500">Dasha year: {DASHA_YEARS[chart.meta.dashaYear ?? "julian"].label}. Times shown for short periods are UTC.</p>
}

function VimshottariTable({ chart }: { chart: BirthChart }) {
  // Stored charts carry two levels; deeper levels (down to prana) are derived when a row is opened.
  return <DashaTable periods={chart.dashas.vimshottari.periods} getChildren={vimshottariChildren} maxDepth={VIMSHOTTARI_MAX_DEPTH} />
}

export function VimshottariView() {
  return (
    <PageFrame title="Vimshottari Dasha" intro={`120-year cycle from the Moon's nakshatra. Expand a period for the next level: ${VIMSHOTTARI_LEVELS.join(", ").toLowerCase()}.`}>
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              Birth nakshatra <b>{chart.panchang.nakshatra.name}</b> (lord {chart.panchang.nakshatra.lord}); balance of {chart.dashas.vimshottari.periods[0].lord} dasha at birth:{" "}
              <b>{chart.dashas.vimshottari.balanceYears.toFixed(2)} years</b>.
            </p>
            <VimshottariTable chart={chart} />
            <DashaYearNote chart={chart} />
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
            <DashaYearNote chart={chart} />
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
            <p className="text-xs text-gray-500">
              K.N. Rao's rules: no extra year for an exalted lord or deduction for a debilitated one; later cycles repeat the first cycle's years; each mahadasha's antardashas run in that sign's own direction and end with the sign itself.
            </p>
            <DashaYearNote chart={chart} />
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
  const prefs = usePreferences()
  const [styleChoice, setStyle] = useState<"north" | "south" | null>(null)
  const style = styleChoice ?? prefs.chartStyle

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
            <Section
              title="Shodhana and Pindas"
              note="Each BAV after Trikona Shodhana (trine signs reduced by their smallest count) and Ekadhipatya Shodhana (pairs of signs with one lord; a sign counts as occupied if it holds one of the seven planets or the Lagna). Pindas use the standard rasi and graha multipliers. The Shodhana rules and Pindas reproduce P.V.R. Narasimha Rao's worked examples."
            >
              <ShodhanaTable chart={chart} />
            </Section>
            <Section title="Prastaraka" note="Which contributor gave each bindu of a planet's BAV (1 = bindu). Used for the kakshya test of transits.">
              <PrastarakaTable chart={chart} />
            </Section>
            <p className="text-xs text-gray-500">
              Bindu rules: BPHS as tabulated by B.V. Raman. Some authors (e.g. P.V.R. Narasimha Rao) use different rows for the Moon (from the Moon, Mars and Jupiter) and for Venus (from Mars); totals are the same.
            </p>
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
                        <td key={d} className={`${td} ${d === 9 && s === p.sign ? "font-semibold text-yellow-800" : ""}`}>
                          {SIGNS[s].name}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <p className="text-xs text-gray-500">Highlighted D9 cells are vargottama: the planet occupies the same sign in D1 and D9.</p>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

const v2 = (n: number) => n.toFixed(2)

function NumberTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={`${th} ${i ? "text-right" : ""}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])} className="border-t border-gray-100">
            {r.map((c, i) => (
              <td key={i} className={`${td} ${i ? "text-right tabular-nums" : "font-medium"}`}>
                {typeof c === "number" ? v2(c) : c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </TableShell>
  )
}

export function ShadbalaView() {
  return (
    <PageFrame
      title="Shadbala & Bhava Bala"
      intro="The six sources of planetary strength (positional, directional, temporal, motional, natural and aspectual) and the strength of the twelve bhavas, in virupas (60 virupas = 1 rupa)."
    >
      <WithChart>
        {(chart) => {
          const s = chart.strength
          if (!s) {
            const polar = chart.meta.warnings?.some((w) => w.code === "strength-unavailable")
            return (
              <>
                <BirthSummary chart={chart} />
                {!polar && (
                  <p className="rounded-lg bg-yellow-50 px-3 py-2 text-sm text-yellow-900" role="note">
                    This chart was calculated before strength calculations were added. Generate it again to see Shadbala and Bhava Bala.
                  </p>
                )}
              </>
            )
          }
          const sb = s.shadbala
          return (
            <>
              <BirthSummary chart={chart} />
              <Section title="Shadbala" note="A ratio of 1 or more means the planet reaches the minimum strength given in BPHS.">
                <NumberTable
                  head={["Planet", "Sthana", "Dig", "Kala", "Cheshta", "Naisargika", "Drik", "Total", "Rupas", "Required", "Ratio"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p]
                    return [p, x.sthana.total, x.dig, x.kala.total, x.cheshta, x.naisargika, x.drik, x.total, x.rupas, x.required, x.ratio]
                  })}
                />
              </Section>
              <Section title="Sthana Bala (positional)">
                <NumberTable
                  head={["Planet", "Uchcha", "Saptavargaja", "Ojayugma", "Kendradi", "Drekkana", "Total"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p].sthana
                    return [p, x.uchcha, x.saptavargaja, x.ojayugma, x.kendradi, x.drekkana, x.total]
                  })}
                />
              </Section>
              <Section title="Kala Bala (temporal)">
                <NumberTable
                  head={["Planet", "Nathonnatha", "Paksha", "Tribhaga", "Abda", "Masa", "Vara", "Hora", "Ayana", "Total"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p].kala
                    return [p, x.nathonnatha, x.paksha, x.tribhaga, x.abda, x.masa, x.vara, x.hora, x.ayana, x.total]
                  })}
                />
                {sb.planetaryWars.length > 0 && (
                  <p className="rounded-lg bg-yellow-50 px-3 py-2 text-sm text-yellow-900" role="note">
                    Planetary war (within 1°): {sb.planetaryWars.map((w) => w.join(" and ")).join("; ")}. Yuddha Bala is not applied, because the rule for the winner has not been validated.
                  </p>
                )}
              </Section>
              <Section
                title="Bhava Bala"
                note="For each Sripati bhava: the Shadbala of the lord of the madhya's sign, directional strength by the sign's nature, and aspects on the madhya. Requires validation: no reference example has been checked yet."
              >
                <NumberTable
                  head={["Bhava", "Sign", "Lord", "Adhipati", "Dig", "Drishti", "Total", "Rupas"]}
                  rows={s.bhavaBala.map((b) => [String(b.bhava), SIGNS[b.sign].name, b.lord, b.adhipati, b.dig, b.drishti, b.total, b.rupas])}
                />
              </Section>
              <p className="text-xs text-gray-500">
                Shadbala is checked against the worked examples of B.V. Raman (Graha and Bhava Balas) and V.P. Jain. Cheshta Bala uses modern mean planetary longitudes; the books use Surya Siddhanta values, which differ most for Mercury.
              </p>
            </>
          )
        }}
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
  const tz = chart.input.place.timezone
  const fmtDate = (iso: string, withTime = true) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "2-digit", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) }).format(new Date(iso))
  return (
    <>
      <BirthSummary chart={chart} />
      <div className="flex flex-wrap gap-3 text-sm">
        <span className={`rounded-full px-3 py-1 ${data.sadeSati.active ? "bg-orange-100 text-orange-800" : "bg-gray-100 text-gray-700"}`}>
          Sade Sati: {data.sadeSati.active ? `active (${data.sadeSati.phase} phase)` : "not active"}
        </span>
        {data.kantakaShani && <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-800">Kantaka Shani (Saturn 4th from Moon)</span>}
        {data.ashtamaShani && <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">Ashtama Shani (Saturn 8th from Moon)</span>}
        {data.tarabala && (
          <span
            className={`rounded-full px-3 py-1 ${data.tarabala.favourable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}
            title="Count from the birth nakshatra to the Moon's nakshatra now; the 1st, 3rd, 5th and 7th taras are unfavourable (Narada Purana 56.21.286)"
          >
            Tarabala: {data.tarabala.name} ({data.tarabala.count}) · {data.tarabala.favourable ? "favourable" : "unfavourable"}
          </span>
        )}
        {data.chandrabala && (
          <span
            className={`rounded-full px-3 py-1 ${data.chandrabala.favourable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}
            title="Moon in the 1st, 3rd, 6th, 7th, 10th or 11th from the natal Moon, without vedha (Narada Purana 56.20.272)"
          >
            Chandrabala: Moon {data.chandrabala.house} from natal Moon · {data.chandrabala.favourable ? "favourable" : data.chandrabala.obstructedBy.length ? `obstructed by ${data.chandrabala.obstructedBy.join(", ")}` : "unfavourable"}
          </span>
        )}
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
            <th className={th} title="Bindus in the transit sign from the planet's own natal BAV">BAV</th>
            <th className={th} title="Kakshya lord; ✓ if that lord gave a bindu here in the planet's BAV">Kakshya</th>
            <th className={th}>Vedha</th>
            <th className={th}>Next sign change</th>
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
              <td className={`${td} tabular-nums`}>{p.sav ?? sav[p.sign]}</td>
              <td className={`${td} tabular-nums`}>{p.bav ?? "—"}</td>
              <td className={`${td} whitespace-nowrap`}>{p.kakshya ? `${p.kakshya.lord}${p.kakshya.bindu ? " ✓" : ""}` : "—"}</td>
              <td className={td}>
                {!p.vedha || !p.vedha.favourable ? (
                  <span className="text-gray-400">—</span>
                ) : p.vedha.obstructedBy.length ? (
                  <span className="text-orange-700">
                    Obstructed by {p.vedha.obstructedBy.join(", ")} ({p.vedha.vedhaHouse})
                  </span>
                ) : (
                  <span className="text-green-700">Favourable</span>
                )}
              </td>
              <td className={`${td} whitespace-nowrap`}>
                {p.nextIngress ? `${SIGNS[p.nextIngress.sign].name}${p.nextIngress.direct ? "" : " (R)"}, ${fmtDate(p.nextIngress.at)}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </TableShell>
      <p className="text-xs text-gray-500">
        As of {new Date(data.at).toLocaleString()}. Vedha: houses from the natal Moon (Gochara Phaladeepika / Pulippani); Sun–Saturn and Moon–Mercury do not obstruct each other and the Sun does not obstruct Venus. Times in {tz}.
      </p>
      {data.sadeSatiPeriods && (
        <Section title="Sade Sati periods" note="Saturn in the 12th, 1st or 2nd sign from the natal Moon, from exact ingresses, within 10 years before and 30 years after today. A retrograde exit and re-entry starts a new row.">
          {data.sadeSatiPeriods.length === 0 ? (
            <p className="text-sm text-gray-500">None in this window.</p>
          ) : (
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>From</th>
                  <th className={th}>To</th>
                  <th className={th}>Phases</th>
                </tr>
              </thead>
              <tbody>
                {data.sadeSatiPeriods.map((p) => (
                  <tr key={p.start} className="border-t border-gray-100">
                    <td className={`${td} whitespace-nowrap`}>
                      {p.clippedStart ? <span className="text-gray-500">before </span> : null}
                      {fmtDate(p.start, false)}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {p.clippedEnd ? <span className="text-gray-500">after </span> : null}
                      {fmtDate(p.end, false)}
                    </td>
                    <td className={td}>{p.phases.map((ph) => `${ph.phase} ${fmtDate(ph.start, false)} – ${fmtDate(ph.end, false)}`).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </Section>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Rule-based predictions

const CATEGORY_LABEL: Record<string, string> = { marriage: "Marriage", career: "Career and job changes" }

export function PredictionsView() {
  return (
    <PageFrame
      title="Life Prediction Chart"
      intro="Rule-based timing from classical texts (Phaladeepika): the chart's promise, then Vimshottari periods intersected with transits. Every window lists the rules that produced it."
    >
      <WithChart>{(chart) => <PredictionsContent chart={chart} />}</WithChart>
    </PageFrame>
  )
}

function PredictionsContent({ chart }: { chart: BirthChart }) {
  const [years, setYears] = useState(20)
  const [data, setData] = useState<PredictionReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setData(null)
    setError(null)
    const from = new Date()
    astroAPI
      .predictions(chart.input, { ayanamsa: chart.meta.ayanamsa, nodeType: chart.meta.nodeType }, { from, to: new Date(from.getTime() + years * 365.25 * 86400000) })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [chart, years])

  const tz = chart.input.place.timezone
  const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso))
  return (
    <>
      <BirthSummary chart={chart} />
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Scores are sums of rule points (weights chosen by the developers, not from the texts) and have not been calibrated against real
        outcomes. They rank windows within this chart; they are not probabilities.
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        Look ahead
        <select className="rounded-md border border-gray-300 px-2 py-1" value={years} onChange={(e) => setYears(Number(e.target.value))}>
          {[5, 10, 20, 30].map((y) => (
            <option key={y} value={y}>
              {y} years
            </option>
          ))}
        </select>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <ChartLoading />}
      {data?.categories.map((c) => (
        <Section key={c.category} title={CATEGORY_LABEL[c.category] ?? c.category}>
          <div className="rounded-xl border border-gray-100 p-4">
            <p className="text-sm font-medium text-gray-900">
              Natal promise: {c.natal.net > 0 ? "+" : ""}
              {c.natal.net} (supportive {c.natal.supportive}, obstructive {c.natal.obstructive})
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {c.natal.rules.map((r) => (
                <li key={r.ruleId} className={r.holds ? "text-gray-800" : "text-gray-400"}>
                  <span className={r.holds ? (r.effect === "obstructive" ? "text-red-700" : "text-green-700") : ""}>{r.holds ? (r.effect === "obstructive" ? "−" : "+") : "·"}</span>{" "}
                  <span className="font-mono text-xs">{r.ruleId}</span> {r.text} <span className="text-xs text-gray-500">({r.source ?? "requires validation"}; weight {r.weight})</span>
                  {r.holds && <span className="block pl-6 text-xs text-gray-500">{r.evidence.join("; ")}</span>}
                </li>
              ))}
            </ul>
          </div>
          {c.profession && (
            <div className="rounded-xl border border-gray-100 p-4 text-sm text-gray-700">
              <p className="font-medium text-gray-900">Profession indicators (Phaladeepika 5.1–5.8)</p>
              {c.profession.map((p) => (
                <p key={p.from} className="mt-1">
                  From the {p.from}: 10th lord {p.tenthLord}, its navamsa lord {p.navamsaLord} — {p.indication}.
                </p>
              ))}
              <p className="mt-1 text-xs text-gray-500">The text uses the stronger of the Lagna and the Moon; both are shown.</p>
            </div>
          )}
          {c.windows.length === 0 ? (
            <p className="text-sm text-gray-500">No supported window in this range.</p>
          ) : (
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>Best stretch</th>
                  <th className={th}>Dasha</th>
                  <th className={th}>Score</th>
                  <th className={th}>Breakdown</th>
                </tr>
              </thead>
              <tbody>
                {c.windows.map((w, i) => (
                  <tr key={w.start + w.antardasha} className="border-t border-gray-100 align-top">
                    <td className={td}>{i + 1}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {fmt(w.start)} – {fmt(w.end)}
                      {w.period && <span className="block text-xs text-gray-500">within {fmt(w.period.start)} – {fmt(w.period.end)}</span>}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {w.mahadasha} / {w.antardasha}
                    </td>
                    <td className={`${td} tabular-nums font-medium`}>{w.score}</td>
                    <td className={`${td} text-xs text-gray-600`}>
                      {w.components.map((k, j) => (
                        <span key={j} className="block">
                          <span className={k.points < 0 ? "text-red-700" : "text-green-700"}>
                            {k.points > 0 ? "+" : ""}
                            {k.points}
                          </span>{" "}
                          <span className="font-mono">{k.ruleId}</span> {k.detail}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
          {c.changes.length > 0 && (
            <p className="text-sm text-gray-600">
              <b>Periods indicating change of position</b> (Phaladeepika 20.14, 20.28):{" "}
              {c.changes.map((w) => `${w.mahadasha}/${w.antardasha} ${fmt(w.start)} – ${fmt(w.end)}`).join("; ")}
            </p>
          )}
        </Section>
      ))}
      {data && data.notes.length > 0 && <p className="text-xs text-gray-500">{data.notes.join(" ")}</p>}
    </>
  )
}
