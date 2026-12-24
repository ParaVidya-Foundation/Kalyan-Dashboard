"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ChartDiagram } from "@/components/charts/ChartSwitcher"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { astroAPI } from "@/lib/api"
import { SEVEN_PLANETS, SIGNS } from "@/lib/astro/constants"
import { DASHA_YEARS, VIMSHOTTARI_LEVELS, VIMSHOTTARI_MAX_DEPTH, vimshottariChildren, yoginiChildren } from "@/lib/astro/dasha"
import { formatDms } from "@/lib/astro/math"
import type { TransitReport, Varshaphala } from "@/lib/astro/predictive"
import type { PredictionReport } from "@/lib/astro/prediction/engine"
import type { BirthChart } from "@/lib/astro/types"
import { AshtakavargaExplorer } from "@/components/viz/ashtakavarga"
import { DashaSheet } from "@/components/viz/dasha-sheet"
import { DashaTimeline } from "@/components/viz/dasha-timeline"
import { Disclosure, Panel, PlanetName, Segmented, ToneTag } from "@/components/viz/kit"
import { KundliExplorer } from "@/components/viz/kundli-explorer"
import { AspectGrid, HouseCards, PanchangVisual, PlanetCards, VargaGrid } from "@/components/viz/placements"
import { BhavaBalaGraph, ShadbalaExplorer } from "@/components/viz/shadbala"
import { TransitWheel } from "@/components/viz/transit-wheel"
import { WindowTimeline } from "@/components/viz/window-timeline"
import { ZodiacWheel, planetPoint } from "@/components/viz/zodiac-wheel"
import { YOGA_LIBRARY, isDifficult } from "@/lib/astro/yoga-library"
import { yogasOf } from "@/lib/astro/yogas-raman"
import { savTone } from "@/lib/viz/read"
import { BirthSummary, ChartLoading, WithChart } from "./chart-guard"
import { HouseTable, PanchangCard, PlanetTable, PrastarakaTable, ShodhanaTable, TableShell } from "./tables"
import { dateTime, Tx, useTr } from "@/lib/i18n"

export function PageFrame({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  const tr = useTr()
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="@container mx-auto max-w-[90rem]">
        <h1 className="text-balance text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{tr(title)}</h1>
        {intro && <p className="mt-2 max-w-3xl text-gray-600">{tr(intro)}</p>}
        <div className="mt-8 space-y-8">{children}</div>
      </div>
    </section>
  )
}

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  const tr = useTr()
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900">{tr(title)}</h2>
      {note && <p className="text-sm text-gray-500">{tr(note)}</p>}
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
            <Panel>
              <KundliExplorer chart={chart} initialView="wheel" />
            </Panel>
            <PlanetCards chart={chart} />
            <Disclosure title="All positions as a table" open>
              <PlanetTable chart={chart} />
            </Disclosure>
            <PanchangVisual chart={chart} />
            <Disclosure title="Panchang as a table">
              <PanchangCard chart={chart} />
            </Disclosure>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function HousesView() {
  const tr = useTr()
  return (
    <PageFrame title="House Report" intro="Whole-sign houses from the Lagna: sign, lord, where the lord sits, occupants and Sarvashtakavarga strength.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <Panel>
              <KundliExplorer chart={chart} />
            </Panel>
            <HouseCards chart={chart} />
            <Disclosure title="All houses as a table">
              <HouseTable chart={chart} />
            </Disclosure>
            {chart.bhavaChalit && <BhavaChalitTable chart={chart} />}
            {chart.arudhas && (
              <Disclosure
                title="Arudha padas"
                note="BPHS ch. 29–30: count from the house to its lord, then as many signs again; a pada falling in the house or the 7th from it moves to the 10th or 4th. Scorpio and Aquarius use Mars and Saturn."
              >
                <TableShell>
                  <thead className="bg-gray-50">
                    <tr>
                      <th className={th}>{tr("Pada")}</th>
                      <th className={th}>{tr("Name")}</th>
                      <th className={th}>{tr("Sign")}</th>
                      <th className={th}>{tr("House from Lagna")}</th>
                      <th className={th}>{tr("Note")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chart.arudhas.map((a) => (
                      <tr key={a.label} className="border-t border-gray-100">
                        <td className={`${td} font-medium`}>{tr(a.label)}</td>
                        <td className={td}>{tr(a.name)}</td>
                        <td className={td}>{tr(a.signName)}</td>
                        <td className={td}>{a.houseFromLagna}</td>
                        <td className={`${td} text-gray-500`}>
                          {a.exception === "same-house" ? tr("Fell in its own house: 10th taken") : a.exception === "seventh-house" ? tr("Fell in the 7th: 4th taken") : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableShell>
              </Disclosure>
            )}
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

const signDegree = (lon: number) => `${SIGNS[Math.floor(lon / 30) % 12].name} ${formatDms(lon % 30, false)}`

function BhavaChalitTable({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const bc = chart.bhavaChalit!
  return (
    <Disclosure
      title="Bhava Chalit (Sripati)"
      note="Unequal bhavas: the Lagna and MC are the 1st and 10th bhava madhyas, each quadrant is divided in three, and a bhava runs from the sandhi midway to the previous madhya. A planet can sit in a different bhava here than in the whole-sign table above."
    >
      <TableShell>
        <thead className="bg-gray-50">
          <tr>
            <th className={th}>{tr("Bhava")}</th>
            <th className={th}>{tr("Begins (sandhi)")}</th>
            <th className={th}>{tr("Madhya")}</th>
            <th className={th}>{tr("Planets")}</th>
          </tr>
        </thead>
        <tbody>
          {bc.madhya.map((m, i) => (
            <tr key={i} className="border-t border-gray-100">
              <td className={`${td} font-medium`}>{i + 1}</td>
              <td className={`${td} tabular-nums`}>{tr(signDegree(bc.sandhi[i]))}</td>
              <td className={`${td} tabular-nums`}>{tr(signDegree(m))}</td>
              <td className={td}>
                {tr(chart.planets
                  .filter((p) => bc.planets[p.id] === i + 1)
                  .map((p) => p.id)
                  .join(", ") || "—")}
              </td>
            </tr>
          ))}
        </tbody>
      </TableShell>
    </Disclosure>
  )
}

export function AspectsView() {
  const tr = useTr()
  return (
    <PageFrame title="Aspects & Conjunctions" intro="Parashari graha drishti: every planet aspects the 7th sign from itself; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th, and the nodes the 5th and 9th.">
      <WithChart>
        {(chart) => {
          const conj = chart.houses.filter((h) => h.planets.length > 1)
          return (
            <>
              <BirthSummary chart={chart} />
              <Panel>
                <KundliExplorer chart={chart} />
              </Panel>
              <AspectGrid chart={chart} />
              <Section title="Conjunctions (same sign)">
                {conj.length ? (
                  <ul className="space-y-2 text-sm">
                    {conj.map((h) => (
                      <li key={h.house} className="rounded-lg bg-yellow-50/60 px-3 py-2">
                        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          {h.planets.map((p) => (
                            <PlanetName key={p} id={p} />
                          ))}
                          <span className="text-gray-700">
                            {tr("in {signName} (house {house})", { signName: h.signName, house: h.house })}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500">{tr("No two planets share a sign.")}</p>
                )}
              </Section>
              <Disclosure title="All aspects as a table">
                <TableShell>
                  <thead className="bg-gray-50">
                    <tr>
                      <th className={th}>{tr("Planet")}</th>
                      <th className={th}>{tr("Aspect")}</th>
                      <th className={th}>{tr("Sign aspected")}</th>
                      <th className={th}>{tr("House")}</th>
                      <th className={th}>{tr("Planets aspected")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chart.aspects.map((a, i) => (
                      <tr key={i} className="border-t border-gray-100">
                        <td className={`${td} font-medium`}>{tr(a.from)}</td>
                        <td className={td}>{tr("{distance}th", { distance: a.distance })}</td>
                        <td className={td}>{tr(SIGNS[a.toSign].name)}</td>
                        <td className={td}>{a.toHouse}</td>
                        <td className={td}>{tr(a.planets.join(", ") || "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableShell>
              </Disclosure>
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

function YogaDetails({ yoga }: { yoga: BirthChart["yogas"][number] }) {
  const tr = useTr()
  if (!yoga.rule) return null
  return (
    <details className="mt-2 text-xs text-gray-600">
      <summary className="cursor-pointer text-gray-500">{tr("Rule and evidence")}</summary>
      <p className="mt-1">
        <span className="font-medium">{tr("Rule:")}</span> {tr(yoga.rule)}
      </p>
      <p className="mt-1">
        <span className="font-medium">{tr("Source:")}</span> {tr(yoga.source ?? "none checked")}
      </p>
      {yoga.evidence && yoga.evidence.length > 0 && (
        <ul className="mt-1 list-disc pl-4">
          {yoga.evidence.map((e) => (
            <li key={e}>{tr(e)}</li>
          ))}
        </ul>
      )}
    </details>
  )
}

const YOGA_GROUPS: { id: string; label: string; has: (c: BirthChart["yogas"][number]["category"]) => boolean }[] = [
  { id: "all", label: "All", has: () => true },
  { id: "raja", label: "Power and status", has: (c) => c === "raja" || c === "mahapurusha" },
  { id: "dhana", label: "Wealth", has: (c) => c === "dhana" },
  { id: "lights", label: "Sun and Moon", has: (c) => c === "solar" || c === "lunar" },
  { id: "other", label: "Other", has: (c) => c === "other" },
  { id: "dosha", label: "Doshas", has: (c) => c === "dosha" },
]

function YogaGroups({ yogas, children }: { yogas: BirthChart["yogas"]; children: (y: BirthChart["yogas"][number]) => React.ReactNode }) {
  const tr = useTr()
  const [group, setGroup] = useState("all")
  const groups = YOGA_GROUPS.map((g) => ({ ...g, n: yogas.filter((y) => g.has(y.category)).length })).filter((g) => g.n > 0)
  const active = groups.find((g) => g.id === group) ?? groups[0]
  if (!active) return <p className="text-sm text-gray-600">{tr("None of the combinations checked are present in this chart.")}</p>
  return (
    <Section title={tr("Present ({count})", { count: yogas.length })}>
      <Segmented label="Kind of yoga" value={active.id} onChange={setGroup} className="w-fit" options={groups.map((g) => ({ value: g.id, label: `${g.label} ${g.n}` }))} />
      <ul key={active.id} className="grid gap-3 motion-safe:animate-[rise_.3s_ease-out_both] @xl:grid-cols-2">
        {yogas
          .filter((y) => active.has(y.category))
          .map((y) => (
            <li key={y.name}>{children(y)}</li>
          ))}
      </ul>
    </Section>
  )
}

export function YogasView() {
  const tr = useTr()
  return (
    <PageFrame title="Yogas & Doshas" intro="Classical combinations detected in the birth chart.">
      <WithChart>
        {(chart) => {
          const yogas = yogasOf(chart)
          const present = yogas.filter((y) => y.present)
          const absent = yogas.filter((y) => !y.present)
          const m = chart.manglik
          return (
            <>
              <BirthSummary chart={chart} />
              <YogaGroups yogas={present}>
                  {(y) => (
                    <div className={`h-full rounded-2xl border p-4 ${y.category === "dosha" ? "border-red-200 bg-red-50/50" : isDifficult(y) ? "border-gray-200 bg-gray-50/60" : "border-green-200 bg-green-50/50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-gray-900">{tr(y.name)}</p>
                        {y.status && (
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${y.status === "checked" ? "bg-gray-100 text-gray-600" : "bg-amber-100 text-amber-800"}`}>
                            {y.status === "checked" ? tr("Rule checked") : tr("Requires validation")}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-gray-700">{tr(y.description)}</p>
                      {y.planets.length > 0 && (
                        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-gray-800">
                          {y.planets.map((p) => (
                            <PlanetName key={p} id={p} size={22} />
                          ))}
                        </p>
                      )}
                      <YogaDetails yoga={y} />
                      {y.id && YOGA_LIBRARY[y.id] && (
                        <Link href={`/education/library/${YOGA_LIBRARY[y.id]}`} className="mt-3 inline-block text-xs font-medium text-amber-900 hover:underline">
                          {tr("Read in the library")}
                        </Link>
                      )}
                    </div>
                  )}
              </YogaGroups>
              <Section title="Mangal (Kuja) dosha">
                <p className="text-sm text-gray-700">
                  <Tx
                    k="Mars is in house {marsHouse} from the Lagna. From Lagna: {lagna} · from Moon: {moon} · from Venus: {venus}"
                    v={{ marsHouse: m.marsHouse, lagna: <b>{m.fromLagna ? tr("yes") : tr("no")}</b>, moon: <b>{m.fromMoon ? tr("yes") : tr("no")}</b>, venus: <b>{m.fromVenus ? tr("yes") : tr("no")}</b> }}
                  />
                </p>
              </Section>
              <Section title="Not present">
                <p className="text-sm text-gray-500">{absent.map((y) => (y.cancellation ? tr("{yoga} (cancelled: {reason})", { yoga: y.name, reason: y.cancellation }) : tr(y.name))).join(", ")}</p>
              </Section>
              {chart.yogas.some((y) => y.rule) ? (
                <p className="text-xs text-gray-500">
                  {tr("Houses are whole signs. Benefics: Jupiter, Venus, the waxing Moon and Mercury unless it shares a sign with a malefic (Phaladeepika 2.27). Sources are Phaladeepika (tr. V. Subrahmanya Sastri) chapter.verse and B. V. Raman’s Three Hundred Important Combinations by number; rules without a checked source are marked “Requires validation”. Strength and timing are not assessed.")}
                </p>
              ) : (
                <p className="text-xs text-gray-500">{tr("This chart was saved with an older engine: generate it again to see the rule, source and evidence for each yoga.")}</p>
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
  const tr = useTr()
  return <p className="text-xs text-gray-500">{tr("Dasha year: {label}. Times shown for short periods are UTC.", { label: DASHA_YEARS[chart.meta.dashaYear ?? "julian"].label })}</p>
}

/** Levels of each system. Chara stops at the antardasha: K.N. Rao's rule for a further level wasn't found in a source. */
const YOGINI_LEVELS = VIMSHOTTARI_LEVELS.slice(0, 3)
const MUDDA_LEVELS = ["Mudda dasha"]
const CHARA_LEVELS = VIMSHOTTARI_LEVELS.slice(0, 2)
const sheetOf = (chart: BirthChart) => {
  const { vimshottari, yogini, chara } = chart.dashas
  const same = { birth: chart.meta.utc, dashaYear: chart.meta.dashaYear }
  return {
    vimshottari: { ...same, periods: vimshottari.periods, getChildren: vimshottariChildren, levels: VIMSHOTTARI_LEVELS },
    yogini: { ...same, periods: yogini.periods, getChildren: yoginiChildren, levels: YOGINI_LEVELS },
    chara: { ...same, periods: chara.periods, levels: CHARA_LEVELS },
  }
}

export function VimshottariView() {
  const tr = useTr()
  return (
    <PageFrame title="Vimshottari Dasha" intro={tr("120-year cycle from the Moon's nakshatra. Expand a period for the next level: {value}.", { value: VIMSHOTTARI_LEVELS.join(", ").toLowerCase() })}>
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              <Tx
                k="Birth nakshatra {nakshatra} (lord {lord}); balance of {lord2} dasha at birth: {years}."
                v={{ nakshatra: <b>{tr(chart.panchang.nakshatra.name)}</b>, lord: chart.panchang.nakshatra.lord, lord2: chart.dashas.vimshottari.periods[0].lord, years: <b>{tr("{value} years", { value: chart.dashas.vimshottari.balanceYears.toFixed(2) })}</b> }}
              />
            </p>
            <Section title="Every period and date">
              <DashaSheet {...sheetOf(chart).vimshottari} />
            </Section>
            <Panel title="Your periods on a timeline" note="Widths are true to length. Tap a period to open the next level.">
              <DashaTimeline periods={chart.dashas.vimshottari.periods} getChildren={vimshottariChildren} maxDepth={VIMSHOTTARI_MAX_DEPTH} levels={VIMSHOTTARI_LEVELS} birth={chart.meta.utc} />
            </Panel>
            <DashaYearNote chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function YoginiView() {
  const tr = useTr()
  return (
    <PageFrame title="Yogini Dasha" intro="36-year cycle of the eight yoginis, starting from (birth nakshatra + 3) mod 8.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              <Tx k="Balance of {lord} at birth: {years}." v={{ lord: chart.dashas.yogini.periods[0].lord, years: <b>{tr("{value} years", { value: chart.dashas.yogini.balanceYears.toFixed(2) })}</b> }} />
            </p>
            <Section title="Every period and date">
              <DashaSheet {...sheetOf(chart).yogini} />
            </Section>
            <Panel title="Your periods on a timeline" note="Each yogini is coloured by her planet. Tap a period to open its sub-periods.">
              <DashaTimeline periods={chart.dashas.yogini.periods} birth={chart.meta.utc} />
            </Panel>
            <DashaYearNote chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function CharaView() {
  const tr = useTr()
  return (
    <PageFrame title="Chara Dasha (Jaimini)" intro="Sign-based dasha (K.N. Rao method). Period lengths count from each sign to its lord; direction is set by the 9th house from the Lagna.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <p className="text-sm text-gray-700">
              <Tx k="Dasha order runs {direction} from {signName}." v={{ direction: <b>{tr(chart.dashas.chara.direction)}</b>, signName: chart.ascendant.signName }} />
            </p>
            <Section title="Every period and date">
              <DashaSheet {...sheetOf(chart).chara} />
            </Section>
            <Panel title="Your periods on a timeline" note="Each sign is coloured by its lord. Tap a period to open its sub-periods.">
              <DashaTimeline periods={chart.dashas.chara.periods} birth={chart.meta.utc} />
            </Panel>
            <p className="text-xs text-gray-500">
              {tr("K.N. Rao's rules: no extra year for an exalted lord or deduction for a debilitated one; later cycles repeat the first cycle's years; each mahadasha's antardashas run in that sign's own direction and end with the sign itself.")}
            </p>
            <DashaYearNote chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

/** The three systems on one sheet, one at a time. */
function AllDashas({ chart }: { chart: BirthChart }) {
  const [system, setSystem] = useState<"vimshottari" | "yogini" | "chara">("vimshottari")
  return (
    <Section title="Every period and date">
      <Segmented label="Dasha system" value={system} onChange={setSystem} options={[{ value: "vimshottari", label: "Vimshottari" }, { value: "yogini", label: "Yogini" }, { value: "chara", label: "Chara (Jaimini)" }]} />
      <DashaSheet key={system} {...sheetOf(chart)[system]} />
      <DashaYearNote chart={chart} />
    </Section>
  )
}

export function DashaOverviewView() {
  const tr = useTr()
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
              <div className="grid gap-4 @xl:grid-cols-3">
                {systems.map((s) => {
                  const md = s.periods.find((p) => p.start <= now && now < p.end)
                  const ad = md?.sub?.find((p) => p.start <= now && now < p.end)
                  return (
                    <Link key={s.name} href={s.href} className="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-yellow-300 hover:shadow">
                      <p className="text-sm font-medium text-gray-500">{tr(s.name)}</p>
                      <p className="mt-1 text-lg font-semibold text-gray-900">{md ? tr(`${md.lord}${ad ? ` / ${ad.lord}` : ""}`) : "—"}</p>
                      {md && (
                        <p className="text-xs text-gray-500">
                          {md.start.slice(0, 10)} → {md.end.slice(0, 10)}
                        </p>
                      )}
                    </Link>
                  )
                })}
              </div>
              <AllDashas chart={chart} />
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
  const tr = useTr()
  const birthYear = Number(chart.input.date.slice(0, 4))
  const [year, setYear] = useState(() => Math.max(birthYear, new Date().getFullYear()))
  const [data, setData] = useState<Varshaphala | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [style, setStyle] = useChartStyle()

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
          {tr("Year")}
        </label>
        <input
          id="vy"
          type="number"
          className="h-10 w-28 rounded-xl border border-amber-200 px-3"
          min={birthYear}
          max={birthYear + 120}
          value={year}
          onChange={(e) => setYear(Number(e.target.value) || year)}
        />
        <Segmented
          label="Chart style"
          value={style}
          onChange={setStyle}
          options={[
            { value: "north", label: "North" },
            { value: "south", label: "South" },
          ]}
        />
      </div>
      {error && <p className="text-sm text-red-600">{tr(error)}</p>}
      {!data && !error && <ChartLoading />}
      {data && (
        <>
        <Panel title={tr("Mudda dasha: the periods of {year}", { year })} note="The year split among the planets, drawn to scale.">
          <DashaTimeline periods={data.muddaDasha} />
        </Panel>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 @3xl:grid-cols-2">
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
                  ["Muntha", tr("{signName} (house {house}, lord {lord})", { signName: data.muntha.signName, house: data.muntha.house, lord: data.muntha.lord })],
                ].map(([k, v]) => (
                  <tr key={k} className="border-t border-gray-100 first:border-t-0">
                    <td className={`${td} w-40 font-medium text-gray-600`}>{tr(k)}</td>
                    <td className={td}>{tr(v)}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <h3 className="font-semibold text-gray-900">{tr("Mudda dasha")}</h3>
            <DashaSheet periods={data.muddaDasha} levels={MUDDA_LEVELS} />
          </div>
        </div>
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Calculations

export function AshtakavargaView() {
  const tr = useTr()
  return (
    <PageFrame
      title="Ashtakavarga"
      intro="How much support each part of your chart gives to the planets passing through it, counted in points called bindus."
    >
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <AshtakavargaExplorer chart={chart} />
            <Disclosure
              title="Shodhana and Pindas"
              note="Each BAV after Trikona Shodhana (trine signs reduced by their smallest count) and Ekadhipatya Shodhana (pairs of signs with one lord; a sign counts as occupied if it holds one of the seven planets or the Lagna). Pindas use the standard rasi and graha multipliers. The Shodhana rules and Pindas reproduce P.V.R. Narasimha Rao's worked examples."
            >
              <ShodhanaTable chart={chart} />
            </Disclosure>
            <Disclosure title="Prastaraka" note="Which contributor gave each bindu of a planet's BAV (1 = bindu). Used for the kakshya test of transits.">
              <PrastarakaTable chart={chart} />
            </Disclosure>
            <p className="text-xs text-gray-500">
              {tr("Bindu rules: BPHS as tabulated by B.V. Raman. Some authors (e.g. P.V.R. Narasimha Rao) use different rows for the Moon (from the Moon, Mars and Jupiter) and for Venus (from Mars); totals are the same.")}
            </p>
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

export function SaptavargaView() {
  return (
    <PageFrame title="Saptavarga" intro="Where each planet falls in the divisional charts, and how comfortable it is there. Saptavarga is the principal seven: D1, D2, D3, D7, D9, D12 and D30.">
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <VargaGrid chart={chart} />
          </>
        )}
      </WithChart>
    </PageFrame>
  )
}

const v2 = (n: number) => n.toFixed(2)

function NumberTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const tr = useTr()
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={`${th} ${i ? "text-right" : ""}`}>
              {tr(h)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])} className="border-t border-gray-100">
            {r.map((c, i) => (
              <td key={i} className={`${td} ${i ? "text-right tabular-nums" : "font-medium"}`}>
                {typeof c === "number" ? tr(v2(c)) : tr(c)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </TableShell>
  )
}

export function ShadbalaView() {
  const tr = useTr()
  return (
    <PageFrame
      title="Shadbala & Bhava Bala"
      intro="How able each planet is to deliver its results, from six sources of strength, and how strong each house is. Measured in virupas; 60 virupas make 1 rupa."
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
                    {tr("This chart was calculated before strength calculations were added. Generate it again to see Shadbala and Bhava Bala.")}
                  </p>
                )}
              </>
            )
          }
          const sb = s.shadbala
          return (
            <>
              <BirthSummary chart={chart} />
              <ShadbalaExplorer shadbala={sb} />
              <BhavaBalaGraph bhavas={s.bhavaBala} />
              <Disclosure title="Shadbala: every number" note="A ratio of 1 or more means the planet reaches the minimum strength given in BPHS.">
                <NumberTable
                  head={["Planet", "Sthana", "Dig", "Kala", "Cheshta", "Naisargika", "Drik", "Total", "Rupas", "Required", "Ratio"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p]
                    return [p, x.sthana.total, x.dig, x.kala.total, x.cheshta, x.naisargika, x.drik, x.total, x.rupas, x.required, x.ratio]
                  })}
                />
              </Disclosure>
              <Disclosure title="Sthana Bala (positional)">
                <NumberTable
                  head={["Planet", "Uchcha", "Saptavargaja", "Ojayugma", "Kendradi", "Drekkana", "Total"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p].sthana
                    return [p, x.uchcha, x.saptavargaja, x.ojayugma, x.kendradi, x.drekkana, x.total]
                  })}
                />
              </Disclosure>
              <Disclosure title="Kala Bala (temporal)">
                <NumberTable
                  head={["Planet", "Nathonnatha", "Paksha", "Tribhaga", "Abda", "Masa", "Vara", "Hora", "Ayana", "Total"]}
                  rows={SEVEN_PLANETS.map((p) => {
                    const x = sb.planets[p].kala
                    return [p, x.nathonnatha, x.paksha, x.tribhaga, x.abda, x.masa, x.vara, x.hora, x.ayana, x.total]
                  })}
                />
                {sb.planetaryWars.length > 0 && (
                  <p className="rounded-lg bg-yellow-50 px-3 py-2 text-sm text-yellow-900" role="note">
                    {tr("Planetary war (within 1°): {value}. Yuddha Bala is not applied, because the rule for the winner has not been validated.", { value: sb.planetaryWars.map((w) => w.join(" and ")).join("; ") })}
                  </p>
                )}
              </Disclosure>
              <Disclosure
                title="Bhava Bala: every number"
                note="For each Sripati bhava: the Shadbala of the lord of the madhya's sign, directional strength by the sign's nature, and aspects on the madhya. Requires validation: no reference example has been checked yet."
              >
                <NumberTable
                  head={["Bhava", "Sign", "Lord", "Adhipati", "Dig", "Drishti", "Total", "Rupas"]}
                  rows={s.bhavaBala.map((b) => [String(b.bhava), SIGNS[b.sign].name, b.lord, b.adhipati, b.dig, b.drishti, b.total, b.rupas])}
                />
              </Disclosure>
              <p className="text-xs text-gray-500">
                {tr("Shadbala is checked against the worked examples of B.V. Raman (Graha and Bhava Balas) and V.P. Jain. Cheshta Bala uses modern mean planetary longitudes; the books use Surya Siddhanta values, which differ most for Mercury.")}
              </p>
            </>
          )
        }}
      </WithChart>
    </PageFrame>
  )
}

export function ShadowPlanetsView() {
  const tr = useTr()
  return (
    <PageFrame
      title="Shadow Planets (Upagrahas)"
      intro="Sun-based aprakasha grahas (Dhuma, Vyatipata, Parivesha, Indrachapa, Upaketu) and the time-based Gulika and Mandi."
    >
      <WithChart>
        {(chart) => (
          <>
            <BirthSummary chart={chart} />
            <Panel title="Where they fall" note="Inner ring: the nine planets. Outer ring: the shadow points, at their exact degrees.">
              <div className="flex justify-center">
                <ZodiacWheel
                  ascendant={chart.ascendant.longitude}
                  points={chart.planets.map(planetPoint)}
                  outer={chart.upagrahas.map((u) => ({ id: u.name, abbr: u.name === "Mandi" ? "Mn" : u.name.slice(0, 2), longitude: u.position.longitude, color: "#57534E" }))}
                  label="Shadow points and planets on one zodiac"
                />
              </div>
            </Panel>
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>{tr("Upagraha")}</th>
                  <th className={th}>{tr("Sign")}</th>
                  <th className={th}>{tr("Degree")}</th>
                  <th className={th}>{tr("Nakshatra")}</th>
                  <th className={th}>{tr("House")}</th>
                </tr>
              </thead>
              <tbody>
                {chart.upagrahas.map((u) => (
                  <tr key={u.name} className="border-t border-gray-100">
                    <td className={`${td} font-medium`}>{tr(u.name)}</td>
                    <td className={td}>{tr(u.position.signName)}</td>
                    <td className={`${td} tabular-nums`}>{tr(formatDms(u.position.degree))}</td>
                    <td className={td}>
                      {tr(u.position.nakshatra)} ({u.position.pada})
                    </td>
                    <td className={td}>{u.house}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
            <p className="text-xs text-gray-500">{tr("Gulika is the ascendant at the start of Saturn's portion of the day/night of birth; Mandi at its middle.")}</p>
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
  const tr = useTr()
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

  if (error) return <p className="text-sm text-red-600">{tr(error)}</p>
  if (!data) return <ChartLoading />
  const sav = chart.ashtakavarga.sav
  const tz = chart.input.place.timezone
  const fmtDate = (iso: string, withTime = true) =>
    dateTime("en-IN", { timeZone: tz, day: "2-digit", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) }).format(new Date(iso))
  return (
    <>
      <BirthSummary chart={chart} />
      <div className="flex flex-wrap gap-3 text-sm">
        <span className={`rounded-full px-3 py-1 ${data.sadeSati.active ? "bg-orange-100 text-orange-800" : "bg-gray-100 text-gray-700"}`}>
          {tr("Sade Sati:")}{" "}{data.sadeSati.active ? tr("active ({phase} phase)", { phase: data.sadeSati.phase }) : tr("not active")}
        </span>
        {data.kantakaShani && <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-800">{tr("Kantaka Shani (Saturn 4th from Moon)")}</span>}
        {data.ashtamaShani && <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">{tr("Ashtama Shani (Saturn 8th from Moon)")}</span>}
        {data.tarabala && (
          <span
            className={`rounded-full px-3 py-1 ${data.tarabala.favourable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}
            title={tr("Count from the birth nakshatra to the Moon's nakshatra now; the 1st, 3rd, 5th and 7th taras are unfavourable (Narada Purana 56.21.286)")}
          >
            {tr("Tarabala: {label} ({count}) ·", { label: data.tarabala.name, count: data.tarabala.count })}{" "}{data.tarabala.favourable ? tr("favourable") : tr("unfavourable")}
          </span>
        )}
        {data.chandrabala && (
          <span
            className={`rounded-full px-3 py-1 ${data.chandrabala.favourable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}
            title={tr("Moon in the 1st, 3rd, 6th, 7th, 10th or 11th from the natal Moon, without vedha (Narada Purana 56.20.272)")}
          >
            {tr("Chandrabala: Moon {house} from natal Moon ·", { house: data.chandrabala.house })}{" "}{data.chandrabala.favourable ? tr("favourable") : data.chandrabala.obstructedBy.length ? tr("obstructed by {value}", { value: data.chandrabala.obstructedBy.join(", ") }) : tr("unfavourable")}
          </span>
        )}
      </div>
      <TransitWheel chart={chart} data={data} />
      <TableShell>
        <thead className="bg-gray-50">
          <tr>
            <th className={th}>{tr("Planet")}</th>
            <th className={th}>{tr("Transit sign")}</th>
            <th className={th}>{tr("Degree")}</th>
            <th className={th}>{tr("Nakshatra")}</th>
            <th className={th}>{tr("From Lagna")}</th>
            <th className={th}>{tr("From Moon")}</th>
            <th className={th}>{tr("SAV of sign")}</th>
            <th className={th} title={tr("Bindus in the transit sign from the planet's own natal BAV")}>{tr("BAV")}</th>
            <th className={th} title={tr("Kakshya lord; ✓ if that lord gave a bindu here in the planet's BAV")}>{tr("Kakshya")}</th>
            <th className={th}>{tr("Vedha")}</th>
            <th className={th}>{tr("Next sign change")}</th>
          </tr>
        </thead>
        <tbody>
          {data.planets.map((p) => (
            <tr key={p.id} className="border-t border-gray-100">
              <td className={`${td} font-medium`}>
                <PlanetName id={p.id}>{p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? " (R)" : ""}</PlanetName>
              </td>
              <td className={td}>{tr(p.signName)}</td>
              <td className={`${td} tabular-nums`}>{tr(formatDms(p.degree, false))}</td>
              <td className={td}>{tr(p.nakshatra)}</td>
              <td className={td}>{p.houseFromLagna}</td>
              <td className={td}>{p.houseFromMoon}</td>
              <td className={`${td} tabular-nums`}>
                <ToneTag tone={savTone(p.sav ?? sav[p.sign])} label={String(p.sav ?? sav[p.sign])} />
              </td>
              <td className={`${td} tabular-nums`}>{tr(p.bav ?? "—")}</td>
              <td className={`${td} whitespace-nowrap`}>{p.kakshya ? `${tr(p.kakshya.lord)}${p.kakshya.bindu ? " ✓" : ""}` : "—"}</td>
              <td className={td}>
                {!p.vedha || !p.vedha.favourable ? (
                  <span className="text-gray-400">—</span>
                ) : p.vedha.obstructedBy.length ? (
                  <span className="text-orange-700">
                    {tr("Obstructed by {value} ({vedhaHouse})", { value: p.vedha.obstructedBy.join(", "), vedhaHouse: p.vedha.vedhaHouse })}
                  </span>
                ) : (
                  <span className="text-green-700">{tr("Favourable")}</span>
                )}
              </td>
              <td className={`${td} whitespace-nowrap`}>
                {p.nextIngress ? tr(`${SIGNS[p.nextIngress.sign].name}${p.nextIngress.direct ? "" : " (R)"}, ${fmtDate(p.nextIngress.at)}`) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </TableShell>
      <p className="text-xs text-gray-500">
        {tr("As of {date}. Vedha: houses from the natal Moon (Gochara Phaladeepika / Pulippani); Sun–Saturn and Moon–Mercury do not obstruct each other and the Sun does not obstruct Venus. Times in {tz}.", { date: new Date(data.at).toLocaleString(), tz })}
      </p>
      {data.sadeSatiPeriods && (
        <Section title="Sade Sati periods" note="Saturn in the 12th, 1st or 2nd sign from the natal Moon, from exact ingresses, within 10 years before and 30 years after today. A retrograde exit and re-entry starts a new row.">
          {data.sadeSatiPeriods.length === 0 ? (
            <p className="text-sm text-gray-500">{tr("None in this window.")}</p>
          ) : (
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>{tr("From")}</th>
                  <th className={th}>{tr("To")}</th>
                  <th className={th}>{tr("Phases")}</th>
                </tr>
              </thead>
              <tbody>
                {data.sadeSatiPeriods.map((p) => (
                  <tr key={p.start} className="border-t border-gray-100">
                    <td className={`${td} whitespace-nowrap`}>
                      {p.clippedStart ? <span className="text-gray-500">{tr("before")}</span> : null}
                      {fmtDate(p.start, false)}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {p.clippedEnd ? <span className="text-gray-500">{tr("after")}</span> : null}
                      {fmtDate(p.end, false)}
                    </td>
                    <td className={td}>{p.phases.map((ph) => `${tr(ph.phase)} ${fmtDate(ph.start, false)} – ${fmtDate(ph.end, false)}`).join("; ")}</td>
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
  const tr = useTr()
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
  const fmt = (iso: string) => dateTime("en-IN", { timeZone: tz, day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso))
  return (
    <>
      <BirthSummary chart={chart} />
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        {tr("Scores are sums of rule points (weights chosen by the developers, not from the texts) and have not been calibrated against real outcomes. They rank windows within this chart; they are not probabilities.")}
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        {tr("Look ahead")}
        <select className="rounded-md border border-gray-300 px-2 py-1" value={years} onChange={(e) => setYears(Number(e.target.value))}>
          {[5, 10, 20, 30].map((y) => (
            <option key={y} value={y}>
              {tr("{y} years", { y })}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="text-sm text-red-600">{tr(error)}</p>}
      {!data && !error && <ChartLoading />}
      {data?.categories.map((c) => (
        <Section key={c.category} title={CATEGORY_LABEL[c.category] ?? c.category}>
          <div className="rounded-xl border border-gray-100 p-4">
            <p className="text-sm font-medium text-gray-900">
              {tr("Natal promise: {net} (supportive {supportive}, obstructive {obstructive})", { net: `${c.natal.net > 0 ? "+" : ""}${c.natal.net}`, supportive: c.natal.supportive, obstructive: c.natal.obstructive })}
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {c.natal.rules.map((r) => (
                <li key={r.ruleId} className={r.holds ? "text-gray-800" : "text-gray-400"}>
                  <span className={r.holds ? (r.effect === "obstructive" ? "text-red-700" : "text-green-700") : ""}>{r.holds ? (r.effect === "obstructive" ? "−" : "+") : "·"}</span>{" "}
                  <span className="font-mono text-xs">{tr(r.ruleId)}</span> {tr(r.text)} <span className="text-xs text-gray-500">{tr("({value}; weight {weight})", { value: r.source ?? "requires validation", weight: r.weight })}</span>
                  {r.holds && <span className="block pl-6 text-xs text-gray-500">{tr(r.evidence.join("; "))}</span>}
                </li>
              ))}
            </ul>
          </div>
          {c.profession && (
            <div className="rounded-xl border border-gray-100 p-4 text-sm text-gray-700">
              <p className="font-medium text-gray-900">{tr("Profession indicators (Phaladeepika 5.1–5.8)")}</p>
              {c.profession.map((p) => (
                <p key={p.from} className="mt-1">
                  {tr("From the {from}: 10th lord {tenthLord}, its navamsa lord {navamsaLord} — {indication}.", { from: p.from, tenthLord: p.tenthLord, navamsaLord: p.navamsaLord, indication: p.indication })}
                </p>
              ))}
              <p className="mt-1 text-xs text-gray-500">{tr("The text uses the stronger of the Lagna and the Moon; both are shown.")}</p>
            </div>
          )}
          {c.windows.length === 0 ? (
            <p className="text-sm text-gray-500">{tr("No supported window in this range.")}</p>
          ) : (
            <>
            <WindowTimeline windows={c.windows} years={years} format={fmt} />
            <TableShell>
              <thead className="bg-gray-50">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>{tr("Best stretch")}</th>
                  <th className={th}>{tr("Dasha")}</th>
                  <th className={th}>{tr("Score")}</th>
                  <th className={th}>{tr("Breakdown")}</th>
                </tr>
              </thead>
              <tbody>
                {c.windows.map((w, i) => (
                  <tr key={w.start + w.antardasha} className="border-t border-gray-100 align-top">
                    <td className={td}>{i + 1}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {fmt(w.start)} – {fmt(w.end)}
                      {w.period && <span className="block text-xs text-gray-500">{tr("within {start} – {end}", { start: fmt(w.period.start), end: fmt(w.period.end) })}</span>}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {tr(w.mahadasha)} / {tr(w.antardasha)}
                    </td>
                    <td className={`${td} tabular-nums font-medium`}>{w.score}</td>
                    <td className={`${td} text-xs text-gray-600`}>
                      {w.components.map((k, j) => (
                        <span key={j} className="block">
                          <span className={k.points < 0 ? "text-red-700" : "text-green-700"}>
                            {k.points > 0 ? "+" : ""}
                            {k.points}
                          </span>{" "}
                          <span className="font-mono">{tr(k.ruleId)}</span> {tr(k.detail)}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
            </>
          )}
          {c.changes.length > 0 && (
            <p className="text-sm text-gray-600">
              <b>{tr("Periods indicating change of position")}</b>{" "}{tr("(Phaladeepika 20.14, 20.28): {value}", { value: c.changes.map((w) => `${w.mahadasha}/${w.antardasha} ${fmt(w.start)} – ${fmt(w.end)}`).join("; ") })}
            </p>
          )}
        </Section>
      ))}
      {data && data.notes.length > 0 && <p className="text-xs text-gray-500">{tr(data.notes.join(" "))}</p>}
    </>
  )
}
