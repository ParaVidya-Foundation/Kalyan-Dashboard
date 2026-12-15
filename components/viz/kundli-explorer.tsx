"use client"

import { useMemo, useState, type ReactNode } from "react"
import { MessageCircle, MousePointerClick, X } from "lucide-react"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import type { ChartInteraction, ChartSelection } from "@/components/charts/chart-types"
import { useAssistantStore } from "@/lib/assistant-store"
import { PLANET_IDS, PLANET_SANSKRIT, SIGNS, type PlanetId, type SevenPlanet } from "@/lib/astro/constants"
import { formatDms } from "@/lib/astro/math"
import type { BirthChart } from "@/lib/astro/types"
import { HOUSES, PLANET_COLORS, PLANET_MEANING, listOf, ordinal } from "@/lib/viz/planets"
import { houseIn, placementOf, savTone, shadbalaTone, signDignity, type Placement } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { PlanetBadge, Segmented, TONE, TipBody, ToneTag, useTip } from "./kit"
import { ZodiacWheel, planetPoint } from "./zodiac-wheel"
import { useTr } from "@/lib/i18n"

export type ChartView = "north" | "south" | "wheel"
type Show = "planets" | "degrees" | "bindus"

const isNode = (id: PlanetId) => id === "Rahu" || id === "Ketu"

const DIGNITY_TEXT: Record<string, { label: string; cls: string }> = {
  exalted: { label: "Exalted", cls: "bg-emerald-100 text-emerald-900" },
  moolatrikona: { label: "Moolatrikona", cls: "bg-emerald-100 text-emerald-900" },
  own: { label: "Own sign", cls: "bg-teal-100 text-teal-900" },
  friend: { label: "Friend's sign", cls: "bg-sky-100 text-sky-900" },
  neutral: { label: "Neutral sign", cls: "bg-gray-100 text-gray-800" },
  enemy: { label: "Enemy's sign", cls: "bg-orange-100 text-orange-900" },
  debilitated: { label: "Debilitated", cls: "bg-rose-100 text-rose-900" },
}

export function DignityTag({ dignity, className }: { dignity: string; className?: string }) {
  const tr = useTr()
  const d = DIGNITY_TEXT[dignity]
  return d ? <span className={cn("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", d.cls, className)}>{tr(d.label)}</span> : null
}

/** Retrograde and combust, as words. */
export const planetStates = (p: BirthChart["planets"][number]) => [p.retrograde && !isNode(p.id) && "Retrograde", p.combust && "Combust"].filter((x): x is string => !!x)

/** Selection, tooltips and highlights for one chart, shared by every diagram style. */
export function useKundliInteraction(chart: BirthChart, division: number, placement: Placement, controlled?: [ChartSelection, (s: ChartSelection) => void]) {
  const tr = useTr()
  const own = useState<ChartSelection>(null)
  const [selection, onSelect] = controlled ?? own
  const { on: tipOn, node: tipNode } = useTip()
  const interaction = useMemo<ChartInteraction>(() => {
    const inSign = (sign: number) => PLANET_IDS.filter((id) => placement.signs[id] === sign)
    const picked = selection?.kind === "planet" ? selection.id : null
    const describe: ChartInteraction["describe"] = (s) => {
      if (s.kind === "planet") return tr("{id} in {label}, house {thePlacement}", { id: s.id, label: SIGNS[placement.signs[s.id]].name, thePlacement: houseIn(placement, placement.signs[s.id]) })
      const here = inSign(s.sign)
      return tr("House {thePlacement}, {label}{value}", { thePlacement: houseIn(placement, s.sign), label: SIGNS[s.sign].name, value: here.length ? `: ${tr(listOf(here))}` : `, ${tr("no planets")}` })
    }
    const tip: ChartInteraction["tip"] = (s) => {
      if (s.kind === "sign") {
        const h = houseIn(placement, s.sign)
        const here = inSign(s.sign)
        return tipOn(
          <TipBody title={tr("House {h} · {label}", { h, label: SIGNS[s.sign].name })}>
            <p>{tr(HOUSES[h - 1].governs)}</p>
            <p>{here.length ? tr(listOf(here)) : tr("No planets here")}</p>
            {division === 1 && <p>{tr("{value} Ashtakavarga bindus", { value: chart.ashtakavarga.sav[s.sign] })}</p>}
          </TipBody>,
        )
      }
      const p = chart.planets.find((x) => x.id === s.id)!
      const sign = placement.signs[s.id]
      return tipOn(
        <TipBody title={s.id}>
          <p>
            {tr(SIGNS[sign].name)}
            {division === 1 && tr(` ${formatDms(p.degree, false)}`)}{tr(", house {thePlacement}", { thePlacement: houseIn(placement, sign) })}
          </p>
          {division === 1 && (
            <p>
              {tr("{nakshatra} pada {pada}", { nakshatra: p.nakshatra, pada: p.pada })}
            </p>
          )}
          <p className="text-gray-600">{tr(PLANET_MEANING[s.id])}</p>
        </TipBody>,
      )
    }
    return {
      selection,
      onSelect,
      describe,
      tip,
      lit: picked && division === 1 ? { signs: chart.aspects.filter((a) => a.from === picked).map((a) => a.toSign), color: PLANET_COLORS[picked] } : undefined,
    }
  }, [chart, division, placement, selection, onSelect, tipOn, tr])
  return { interaction, tipNode, selection, onSelect }
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const tr = useTr()
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-amber-100/70 py-2 first:border-t-0">
      <dt className="shrink-0 text-xs text-gray-600">{tr(label)}</dt>
      <dd className="text-right text-sm font-medium text-gray-900">{children}</dd>
    </div>
  )
}

function PlanetChips({ ids, onPick, big }: { ids: readonly PlanetId[]; onPick: (id: PlanetId) => void; big?: boolean }) {
  const tr = useTr()
  return (
    <span className={cn("flex flex-wrap gap-1.5", big ? "gap-2" : "justify-end")}>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onPick(id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full bg-white font-medium text-gray-800 ring-1 ring-amber-200/70 transition hover:ring-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500",
            big ? "min-h-9 py-1 pl-1 pr-3 text-sm" : "py-0.5 pl-0.5 pr-2 text-xs",
          )}
        >
          <PlanetBadge id={id} size={big ? 26 : 20} />
          {tr(id)}
        </button>
      ))}
    </span>
  )
}

/** Everything the chart says about the chosen house or planet, in words. */
export function SelectionPanel({ chart, division, placement, selection, onSelect }: { chart: BirthChart; division: number; placement: Placement; selection: ChartSelection; onSelect: (s: ChartSelection) => void }) {
  const tr = useTr()
  const pickPlanet = (id: PlanetId) => onSelect({ kind: "planet", id })
  const d1 = division === 1

  if (!selection)
    return (
      <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/40 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <MousePointerClick className="h-4 w-4 text-amber-700" aria-hidden />
          {tr("Pick a house or a planet")}
        </p>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-gray-600">{d1 ? tr("Tap the chart, or a planet below. A planet also lights up the houses it aspects.") : tr("Tap the chart, or a planet below, to see where it falls.")}</p>
        <PlanetChips ids={PLANET_IDS} onPick={pickPlanet} big />
      </div>
    )

  const close = (
    <button type="button" onClick={() => onSelect(null)} aria-label={tr("Close details")} className="-mr-2 -mt-2 rounded-full p-2.5 text-gray-500 hover:bg-amber-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
      <X className="h-4 w-4" aria-hidden />
    </button>
  )

  if (selection.kind === "sign") {
    const sign = SIGNS[selection.sign]
    const house = houseIn(placement, sign.index)
    const here = PLANET_IDS.filter((id) => placement.signs[id] === sign.index)
    const lordSign = placement.signs[sign.lord]
    const from = d1 ? [...new Set(chart.aspects.filter((a) => a.toSign === sign.index).map((a) => a.from))] : []
    const bindus = chart.ashtakavarga.sav[sign.index]
    return (
      <div key={`s${sign.index}`} aria-live="polite" className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-5 motion-safe:animate-[rise_.3s_ease-out_both]">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {tr("House {house} · {label}", { house, label: HOUSES[house - 1].name })}
            </h3>
            <p className="text-sm text-gray-600">{tr(HOUSES[house - 1].governs)}</p>
          </div>
          {close}
        </div>
        <dl className="mt-3">
          <Row label="Sign">
            {tr(sign.name)} ({tr(sign.sanskrit)})
          </Row>
          <Row label="Lord">
            {tr("{lord}, in house {thePlacement} ({label})", { lord: sign.lord, thePlacement: houseIn(placement, lordSign), label: SIGNS[lordSign].name })}
          </Row>
          <Row label="Planets here">{here.length ? <PlanetChips ids={here} onPick={pickPlanet} /> : tr("None")}</Row>
          {d1 && <Row label="Aspected by">{from.length ? <PlanetChips ids={from} onPick={pickPlanet} /> : tr("None")}</Row>}
          {d1 && (
            <Row label="Ashtakavarga">
              <span className="inline-flex items-center gap-2">
                {tr("{bindus} bindus", { bindus })}{" "}<ToneTag tone={savTone(bindus)} />
              </span>
            </Row>
          )}
        </dl>
      </div>
    )
  }

  const id = selection.id
  const p = chart.planets.find((x) => x.id === id)!
  const sign = SIGNS[placement.signs[id]]
  const rules = isNode(id) ? [] : SIGNS.filter((s) => s.lord === id).map((s) => houseIn(placement, s.index)).sort((a, b) => a - b)
  const dignity = d1 ? p.dignity : signDignity(id, sign.index)
  const sb = d1 && !isNode(id) ? chart.strength?.shadbala.planets[id as SevenPlanet] : undefined
  const sameAsD1 = !d1 && p.sign === sign.index
  return (
    <div key={`p${id}`} aria-live="polite" className="rounded-2xl border bg-gradient-to-b from-white to-amber-50/40 p-5 motion-safe:animate-[rise_.3s_ease-out_both]" style={{ borderColor: `${PLANET_COLORS[id]}66` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <PlanetBadge id={id} size={44} />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {tr(id)} {PLANET_SANSKRIT[id] !== id && tr(id) === id && <span className="text-sm font-normal text-gray-600">{PLANET_SANSKRIT[id]}</span>}
            </h3>
            <p className="text-sm text-gray-600">{tr(PLANET_MEANING[id])}</p>
          </div>
        </div>
        {close}
      </div>
      <dl className="mt-3">
        <Row label="Sits in">
          <button type="button" onClick={() => onSelect({ kind: "sign", sign: sign.index })} className="rounded text-right underline decoration-amber-300 underline-offset-4 hover:decoration-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            {tr(sign.name)}
            {d1 && tr(` ${formatDms(p.degree, false)}`)}{tr(", house {thePlacement}", { thePlacement: houseIn(placement, sign.index) })}
          </button>
        </Row>
        {d1 && (
          <Row label="Nakshatra">
            {tr("{nakshatra} pada {pada} (lord {nakshatraLord})", { nakshatra: p.nakshatra, pada: p.pada, nakshatraLord: p.nakshatraLord })}
          </Row>
        )}
        {(dignity || sameAsD1) && (
          <Row label="Dignity">
            <span className="flex flex-wrap justify-end gap-1.5">
              {dignity && <DignityTag dignity={dignity} />}
              {sameAsD1 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{division === 9 ? tr("Vargottama") : tr("Same sign as D1")}</span>}
            </span>
          </Row>
        )}
        {d1 && planetStates(p).length > 0 && <Row label="State">{tr(planetStates(p).join(", "))}</Row>}
        {rules.length > 0 && (
          <Row label="Rules">
            {rules.length > 1 ? tr("houses {houses}", { houses: listOf(rules) }) : tr("house {house}", { house: rules[0] })}
          </Row>
        )}
        {d1 && (
          <Row label="Aspects">
            {chart.aspects
              .filter((a) => a.from === id)
              .map((a, i) => (
                <span key={i} className="block">
                  {tr("{distance} to house {toHouse}", { distance: ordinal(a.distance), toHouse: a.toHouse })}
                  {a.planets.length > 0 && <span className="font-normal text-gray-600"> ({tr(a.planets.join(", "))})</span>}
                </span>
              ))}
          </Row>
        )}
        {sb && (
          <Row label="Shadbala">
            <span className="inline-flex flex-wrap items-center justify-end gap-2">
              {tr("{value}% of minimum", { value: Math.round(sb.ratio * 100) })}
              <ToneTag tone={shadbalaTone(sb.ratio)} label={sb.ratio >= 1 ? "Meets it" : "Below it"} />
            </span>
          </Row>
        )}
      </dl>
    </div>
  )
}

/** The kundli a reader can explore: three drawing styles, degrees, bindus and a plain-language panel. */
export function KundliExplorer({ chart, division = 1, initialView }: { chart: BirthChart; division?: number; initialView?: ChartView }) {
  const tr = useTr()
  const placement = useMemo(() => placementOf(chart, division), [chart, division])
  if (!placement) return <p className="rounded-2xl bg-amber-50 p-5 text-sm text-amber-900">{tr("This saved chart does not hold D{division}. Generate it again to see this chart.", { division })}</p>
  return <Explorer chart={chart} division={division} placement={placement} initialView={initialView} />
}

const BINDU_NOTE = "Sarvashtakavarga bindus in each sign: green 28 or more, red below 25."

function Explorer({ chart, division, placement, initialView }: { chart: BirthChart; division: number; placement: Placement; initialView?: ChartView }) {
  const tr = useTr()
  const [chartStyle, setChartStyle] = useChartStyle()
  const askAbout = useAssistantStore((s) => s.askAbout)
  const [choice, setView] = useState<ChartView | null>(initialView ?? null)
  const [mode, setMode] = useState<Show>("planets")
  const { interaction, tipNode, selection, onSelect } = useKundliInteraction(chart, division, placement)
  const d1 = division === 1
  const view = choice ?? chartStyle
  const show = d1 && view !== "wheel" ? mode : "planets"
  const sav = chart.ashtakavarga.sav
  const ix: ChartInteraction = show === "bindus" ? { ...interaction, values: sav, fill: (s) => TONE[savTone(sav[s])].soft } : interaction

  return (
    <div className="@container">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<ChartView>
          label="Chart style"
          value={view}
          onChange={(v) => {
            setView(v === "wheel" ? v : null)
            if (v !== "wheel") setChartStyle(v)
          }}
          options={[{ value: "north", label: "North" }, { value: "south", label: "South" }, ...(d1 ? [{ value: "wheel" as const, label: "Wheel" }] : [])]}
        />
        {d1 && view !== "wheel" && (
          <Segmented<Show>
            label="What to show"
            value={mode}
            onChange={setMode}
            options={[
              { value: "planets", label: "Planets" },
              { value: "degrees", label: "Degrees" },
              { value: "bindus", label: "Bindus" },
            ]}
          />
        )}
      </div>
      <div className="grid items-start gap-5 @xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-center">
          <div key={view} className="-mx-3 flex w-[calc(100%+1.5rem)] justify-center @xl:mx-0 @xl:w-full motion-safe:animate-[rise_.35s_ease-out_both]">
            {view === "wheel" ? (
              <ZodiacWheel ascendant={chart.ascendant.longitude} points={chart.planets.map(planetPoint)} interaction={ix} label="Round birth chart at true degrees" />
            ) : (
              <ChartDiagram chart={chart} division={division} style={view} degrees={show === "degrees"} interaction={ix} />
            )}
          </div>
          <p className="mt-2 text-center text-xs text-gray-600">
            {view === "wheel" ? tr("Dots mark exact degrees; the dashed line is the Lagna. R = retrograde.") : show === "bindus" ? tr(BINDU_NOTE) : view === "north" ? tr("Numbers are signs (1 = Aries). ᴿ = retrograde.") : tr("Signs stay fixed; Asc marks the Lagna. ᴿ = retrograde.")}
          </p>
          <button type="button" onClick={() => askAbout(chart, division)} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-amber-900 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            <MessageCircle className="h-4 w-4" aria-hidden />
            {tr("Ask about this chart")}
          </button>
        </div>
        <SelectionPanel chart={chart} division={division} placement={placement} selection={selection} onSelect={onSelect} />
      </div>
      {tipNode}
    </div>
  )
}
