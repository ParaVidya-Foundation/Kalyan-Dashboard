"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Check, CircleCheck, CircleDot, CircleX, Info, Loader2, Minus, X } from "lucide-react"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import { DateInput } from "@/components/forms/date-input"
import { CONTROL, FormField } from "@/components/forms/form-kit"
import { Btn, Check as Tick } from "@/components/research/library/kit"
import { Dialog } from "@/components/settings/kit"
import { Disclosure, Panel, Segmented } from "@/components/viz/kit"
import { useAuth } from "@/components/auth/auth-provider"
import { AYANAMSA_OPTIONS } from "@/lib/account/preferences"
import { astroAPI } from "@/lib/api"
import type { Confidence, EventResult, Link, MethodResult, RectificationResult, TestResult, TimeWindow } from "@/lib/astro/rectification/engine"
import { EVENT_RULES, PRECISIONS, SETTINGS, ruleOf } from "@/lib/astro/rectification/rules"
import { SOURCES } from "@/lib/astro/rectification/sources"
import type { RectificationInput } from "@/lib/astro/rectification/schema"
import type { BirthChart } from "@/lib/astro/types"
import { formatBirthDate, formatDay } from "@/lib/format-birth"
import { useTr } from "@/lib/i18n"
import { confirmTime, deleteReport, dropDraft, saveReport, type SavedRectification } from "@/lib/rectification/client"
import { openAndKeep } from "@/lib/kundli-sync"
import { cn } from "@/lib/utils"
import { CONFIDENCE_TEXT, METHOD_TEXT, NOTICE_TEXT, REASON_TEXT, TEST_TEXT, VERDICT_TEXT } from "./text"
import { Timeline, clock, span } from "./timeline"
import { eventDate } from "./wizard"

/** The app shows its own dates in Indian time. */
const ZONE = "Asia/Kolkata"
const LEVEL: Record<Confidence, number> = { inconclusive: 0, weak: 1, moderate: 2, good: 3 }
const VERDICT = { supports: { Icon: CircleCheck, tone: "text-emerald-800 bg-emerald-50" }, neutral: { Icon: CircleDot, tone: "text-stone-700 bg-stone-100" }, conflicts: { Icon: CircleX, tone: "text-rose-800 bg-rose-50" } }
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.")
const percent = (share: number) => `${Math.round(share * 100)}%`

type Props = { request: RectificationInput; result: RectificationResult; saved?: SavedRectification; onSaved?: (s: SavedRectification) => void; onEdit?: () => void; onRestart?: () => void }

export function Results({ request, result, saved, onSaved, onEdit, onRestart }: Props) {
  const tr = useTr()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState(0)
  const [saving, setSaving] = useState(false)
  const method = result.methods[index] as MethodResult | undefined
  const { birth, window: asked } = request
  const original = asked.mode === "around" ? `${asked.time} · ${tr("±{n} minutes", { n: asked.minutes })}` : asked.from === asked.to ? tr("Unknown, whole day searched") : `${tr("Unknown")} · ${asked.from} – ${asked.to}`

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-playfair text-3xl text-stone-900 sm:text-4xl">{saved ? saved.label : tr("Birth Time Rectification")}</h1>
          <p className="mt-1.5 break-words text-stone-700">{birth.name} · {formatBirthDate(birth.date)} · {birth.place.name}</p>
          <p className="text-stone-700">{tr("Original time")}: <strong className="font-semibold text-stone-900">{original}</strong></p>
        </div>
        {!saved && (
          <div className="flex flex-wrap gap-2">
            <Btn tone="plain" onClick={onEdit}>{tr("Change entries")}</Btn>
            <Btn tone="plain" onClick={onRestart}>{tr("Start over")}</Btn>
            {method && <Btn onClick={() => setSaving(true)}>{tr("Save report")}</Btn>}
          </div>
        )}
      </header>

      {result.notices.map((n) => (
        <p key={n.code + (n.method ?? "")} className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-stone-800">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-800" aria-hidden /> {tr(NOTICE_TEXT[n.code], { method: n.method ? tr(METHOD_TEXT[n.method].name) : "" })}
        </p>
      ))}

      {method && (
        <>
          {result.methods.length > 1 && (
            <Segmented label="Method" options={result.methods.map((r, i) => ({ value: String(i), label: METHOD_TEXT[r.method].name }))} value={String(index)} onChange={(v) => (setIndex(Number(v)), setPicked(0))} />
          )}
          <Verdict method={method} result={result} request={request} />
          {saved && <Confirm key={`${method.method}${picked}`} saved={saved} request={request} result={result} method={method} window={method.windows[picked]} onSaved={onSaved!} />}
          <Panel title="Possible birth times" note="Numbered ranges led at least one comparison. Choose one to see it in detail.">
            <Timeline result={result} method={method} birth={birth} picked={picked} onPick={setPicked} />
            <Windows method={method} picked={picked} onPick={setPicked} />
          </Panel>
          <Charts request={request} result={result} window={method.windows[picked]} number={picked + 1} />
          <Events request={request} method={method} window={method.windows[picked]} number={picked + 1} />
          <Method request={request} result={result} method={method} />
        </>
      )}
      {saving && <SaveDialog request={request} onClose={() => setSaving(false)} />}
    </div>
  )
}

function Verdict({ method, result, request }: { method: MethodResult; result: RectificationResult; request: RectificationInput }) {
  const tr = useTr()
  const text = CONFIDENCE_TEXT[method.confidence]
  const lead = method.windows[0]
  const open = method.confidence === "inconclusive"
  const fits = { supports: 0, neutral: 0, conflicts: 0 }
  lead.events.forEach((e) => fits[e.verdict]++)
  const day = lead.start.date !== request.birth.date || lead.end.date !== lead.start.date ? ` (${formatBirthDate(lead.start.date)})` : ""
  return (
    <Panel>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-stone-800">
            <span className="flex gap-1" aria-hidden>{[1, 2, 3].map((n) => <span key={n} className={cn("h-2 w-7 rounded-full", n <= LEVEL[method.confidence] ? "bg-amber-600" : "bg-stone-200")} />)}</span>
            {tr(text.label)}
          </p>
          <h2 className="mt-3 text-balance font-playfair text-2xl text-stone-900 sm:text-3xl">{tr(text.title)}</h2>
          {!open && <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-stone-900 sm:text-4xl">{span(lead)}{day}</p>}
          <p className="mt-3 max-w-xl text-pretty text-stone-700">{tr(text.about)}</p>
          {!!method.reasons.length && (
            <ul className="mt-3 space-y-1 text-sm text-stone-700">
              {method.reasons.map((r) => <li key={r} className="flex gap-2"><Minus className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden />{tr(REASON_TEXT[r])}</li>)}
            </ul>
          )}
        </div>
        <dl className="divide-y divide-stone-200 self-start rounded-2xl border border-stone-200 bg-white text-sm">
          <Fact label="Charts compared">{result.candidates.toLocaleString("en-IN")}</Fact>
          <Fact label="Events in the leading range">{tr("{a} support, {b} conflict, {c} neutral", { a: fits.supports, b: fits.conflicts, c: fits.neutral })}</Fact>
          <Fact label="Leads when evidence is left out">{tr("{share} of {n} comparisons", { share: percent(lead.stability), n: method.scans })}</Fact>
          <Fact label="Random dates that fit as well">{tr("{a} of {b} tries", { a: method.random.asGood, b: method.random.sets })}</Fact>
          {method.recorded && <Fact label="Times that fit better than the original">{percent(method.recorded.higher)}</Fact>}
        </dl>
      </div>
    </Panel>
  )
}
function Fact({ label, children }: { label: string; children: ReactNode }) {
  const tr = useTr()
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="text-stone-600">{tr(label)}</dt>
      <dd className="text-right font-medium tabular-nums text-stone-900">{children}</dd>
    </div>
  )
}

function Windows({ method, picked, onPick }: { method: MethodResult; picked: number; onPick: (i: number) => void }) {
  const tr = useTr()
  return (
    <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {method.windows.map((w, i) => (
        <li key={w.start.utc}>
          <button type="button" aria-pressed={i === picked} onClick={() => onPick(i)} className={cn("flex h-full w-full items-start gap-3 rounded-2xl border p-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-amber-500", i === picked ? "border-amber-500 bg-amber-50/70" : "border-stone-200 bg-white hover:border-stone-400")}>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold", i === picked ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-800")}>{i + 1}</span>
            <span className="min-w-0">
              <span className="block font-semibold tabular-nums text-stone-900">{span(w)}</span>
              <span className="block text-[13px] text-stone-600">{tr("{sign} Lagna", { sign: tr(w.best.ascendant.sign) })} · D9 {tr(w.best.vargas.D9)} · D10 {tr(w.best.vargas.D10)}</span>
              <span className="block text-[13px] text-stone-600">{tr("{n} points", { n: `${w.score > 0 ? "+" : ""}${Math.round(w.score)}` })} · {tr("led {share}", { share: percent(w.stability) })}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const cache = new Map<string, Promise<BirthChart>>()
function chartOf(request: RectificationInput, result: RectificationResult, date: string, time: string) {
  const input = { ...request.birth, date, time }
  const key = JSON.stringify([input, result.options])
  let chart = cache.get(key)
  if (!chart) {
    chart = astroAPI.generateChart(input, result.options)
    cache.set(key, chart)
    chart.catch(() => cache.delete(key))
  }
  return chart
}

/** The original chart beside the one for the chosen range, both from the chart engine. */
function Charts({ request, result, window, number }: { request: RectificationInput; result: RectificationResult; window: TimeWindow; number: number }) {
  const tr = useTr()
  const [division, setDivision] = useState("1")
  const [charts, setCharts] = useState<{ was: BirthChart | null; now: BirthChart } | "failed" | null>(null)
  const { recorded } = result
  const { best } = window
  useEffect(() => {
    let live = true
    Promise.all([recorded ? chartOf(request, result, recorded.date, recorded.time) : null, chartOf(request, result, best.date, best.time)]).then(
      ([was, now]) => live && setCharts({ was, now }),
      () => live && setCharts("failed"),
    )
    return () => void (live = false)
  }, [request, result, recorded, best.date, best.time])
  const names = Object.keys(best.vargas)
  const all = ["D1", ...names.filter((n) => n !== "D1")]
  const sign = (s: typeof best, d: string) => (d === "D1" ? s.ascendant.sign : s.vargas[d])
  return (
    <Panel title="Original and rectified chart" note="Only charts whose Lagna changes, or a planet that crosses a boundary, look different. Dasha dates always move a little." actions={<Segmented label="Divisional chart" options={all.map((d) => ({ value: d.slice(1), label: d }))} value={division} onChange={setDivision} />}>
      {charts === "failed" ? (
        <p role="alert" className="text-sm text-stone-700">{tr("The charts couldn't be drawn. Please try again later.")}</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {[
            recorded && { key: "was", title: tr("Original time"), at: recorded, chart: charts?.was },
            { key: "now", title: tr("Range {n}, middle of its best part", { n: number }), at: best, chart: charts?.now },
          ].map((c) => c && (
            <figure key={c.key} className="flex min-w-0 flex-col items-center">
              <figcaption className="mb-3 text-center text-sm text-stone-600"><span className="block font-semibold text-stone-900">{c.title}</span><span className="tabular-nums">{formatBirthDate(c.at.date)}, {c.at.time}</span></figcaption>
              {c.chart ? <ChartDiagram chart={c.chart} division={Number(division)} /> : <div className="aspect-square w-full max-w-sm rounded-2xl bg-stone-100 motion-safe:animate-pulse" />}
            </figure>
          ))}
        </div>
      )}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-stone-600"><tr><th scope="col" className="py-2 pr-4 font-medium">{tr("Ascendant")}</th>{recorded && <th scope="col" className="py-2 pr-4 font-medium">{tr("Original time")}</th>}<th scope="col" className="py-2 font-medium">{tr("Range {n}", { n: number })}</th></tr></thead>
          <tbody className="divide-y divide-stone-200 border-t border-stone-200">
            {all.map((d) => {
              const [was, now] = [recorded && sign(recorded, d), sign(best, d)]
              return (
                <tr key={d}>
                  <th scope="row" className="py-2 pr-4 font-medium text-stone-900">{d}</th>
                  {recorded && <td className="py-2 pr-4 text-stone-800">{tr(was!)}{d === "D1" && ` ${recorded.ascendant.degree.toFixed(1)}°`}</td>}
                  <td className="py-2 text-stone-800">{tr(now)}{d === "D1" && ` ${best.ascendant.degree.toFixed(1)}°`}{recorded && was !== now && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{tr("Changed")}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

const LINK: Record<Link["how"], string> = { owns: "rules house {n}", in: "is in house {n}", aspects: "aspects house {n}", with: "is with the lord of house {n}", signifies: "signifies house {n}" }

function Events({ request, method, window, number }: { request: RectificationInput; method: MethodResult; window: TimeWindow; number: number }) {
  const tr = useTr()
  const before = new Map(method.recorded?.events.map((e) => [e.event, e]))
  const sorted = useMemo(() => [...window.events].sort((a, b) => b.score - a.score), [window])
  const skipped = request.events.length - method.used.length
  return (
    <Panel title="Event by event" note={<>{tr("For range {n}. Each rule counts for a time only as far as it is fulfilled more often than on ordinary dates.", { n: number })}</>}>
      <ul className="space-y-2">
        {sorted.map((e) => <EventRow key={e.event} result={e} request={request} was={before.get(e.event)} method={method} />)}
      </ul>
      {skipped > 0 && <p className="mt-3 text-sm text-stone-600">{tr("{n} events have no rule in this method and were left out.", { n: skipped })}</p>}
    </Panel>
  )
}
function EventRow({ result: e, request, was, method }: { result: EventResult; request: RectificationInput; was?: EventResult; method: MethodResult }) {
  const tr = useTr()
  const event = request.events[e.event]
  const rule = ruleOf(event.kind)
  const { Icon, tone } = VERDICT[e.verdict]
  const why = (t: TestResult) => {
    if (t.id === "transit") return tr(t.hit >= 0.5 ? "Both reach house {n} or its lord." : "They don't both reach house {n} or its lord.", { n: rule.parashari.houses[0] })
    const links = [...new Set((t.links ?? []).map((l) => tr(LINK[l.how], { n: l.house })))].join(", ")
    return `${tr(t.lord ?? "")}: ${links || tr("no link with these houses")}`
  }
  const status = method.method === "parashari" ? rule.parashari.status : (method.method === "kp" ? rule.kp : rule.jaimini)?.status
  return (
    <li>
      <details className="group rounded-2xl border border-stone-200 bg-white">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3 outline-none hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-amber-500 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 basis-48">
            <span className="block font-medium text-stone-900">{tr(rule.label)}</span>
            <span className="block text-sm text-stone-600">{eventDate(event)} · {tr(PRECISIONS[event.precision].label)}</span>
          </span>
          {was && was.verdict !== e.verdict && <span className="text-[13px] text-stone-600">{tr("Original time")}: {tr(VERDICT_TEXT[was.verdict])}</span>}
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", tone)}><Icon className="size-3.5" aria-hidden />{tr(VERDICT_TEXT[e.verdict])}</span>
        </summary>
        <div className="border-t border-stone-200 px-4 py-3">
          <ul className="space-y-2.5">
            {e.tests.map((t) => (
              <li key={t.id} className="flex gap-3 text-sm">
                {t.hit >= 0.5 ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-label={tr("Fulfilled")} /> : <X className="mt-0.5 size-4 shrink-0 text-stone-500" aria-label={tr("Not fulfilled")} />}
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-stone-900">{tr(TEST_TEXT[t.id])}{t.id === "varga" && rule.parashari.varga && ` D${rule.parashari.varga.division}`}</span>
                  <span className="block text-stone-700">{why(t)}</span>
                  <span className="block text-[13px] text-stone-600">{t.hit > 0 && t.hit < 1 && <>{tr("On {share} of the days tested.", { share: percent(t.hit) })} </>}{tr("Usual on ordinary dates: {share}", { share: percent(t.usual) })}</span>
                </span>
              </li>
            ))}
          </ul>
          {status === "practice" && <p className="mt-3 text-[13px] text-stone-600">{tr("These houses are common practice. We found no classical source for this event.")}</p>}
        </div>
      </details>
    </li>
  )
}

function Method({ request, result, method }: { request: RectificationInput; result: RectificationResult; method: MethodResult }) {
  const tr = useTr()
  const { pranapada: p, ruling } = result
  const rows = [...new Set(request.events.map((e) => e.kind))]
  const list = (houses: readonly number[]) => houses.join(", ")
  return (
    <div className="space-y-3">
      <Disclosure title="Where the charts change" note="Times at which an ascendant enters another sign. Between two changes only Dasha dates move.">
        <div className="max-h-80 overflow-auto rounded-xl border border-stone-200" tabIndex={0} role="group" aria-label={tr("Where the charts change")}>
          <table className="w-full text-left text-sm">
            <tbody className="divide-y divide-stone-200">
              {result.changes.map((c, i) => <tr key={i}><td className="px-4 py-2 tabular-nums text-stone-900">{c.at.time}</td><td className="px-4 py-2 text-stone-700">{c.what === "KP" ? tr("KP sub-lord of the Lagna") : c.what === "Moon" ? tr("Moon") : c.what}</td><td className="px-4 py-2 text-stone-900">{tr(c.to)}</td></tr>)}
              {!result.changes.length && <tr><td className="px-4 py-3 text-stone-700">{tr("No ascendant changes in this range.")}</td></tr>}
            </tbody>
          </table>
        </div>
      </Disclosure>
      <Disclosure title="How this was calculated">
        <ol className="max-w-3xl list-decimal space-y-2 pl-5 text-sm leading-relaxed text-stone-700">
          <li>{tr("The range is split wherever an ascendant, a divisional chart, a KP sub-lord or a Dasha on an event date changes. Every piece is one possible chart.")}</li>
          <li>{tr("For each chart, every event is checked with yes-or-no rules: do the running Dasha lords belong to the houses of the event, does the divisional chart agree, do Saturn and Jupiter reach the house?")}</li>
          <li>{tr("The same rules are asked on {n} ordinary dates of the same years. Only the difference counts, so a chart that says yes to everything gains nothing.", { n: SETTINGS.ordinaryDates })}</li>
          <li>{tr("Exact dates count more than vague ones, and several events of one kind count less each.")}</li>
          <li>{tr("The comparison is repeated without each event and each area, and with approximate dates at both ends. Then {n} sets of random dates show how good a fit chance alone gives.", { n: SETTINGS.randomSets })}</li>
        </ol>
        <p className="max-w-3xl text-sm text-stone-700">{tr("The weights and limits are our own choices, not from a classical text or a study. The support rating describes this evidence only. It is not a probability.")}</p>
        <p className="text-[13px] text-stone-600">{tr("Engine {engine}, rules {rules}, ayanamsa: {ayanamsa}", { engine: result.engine, rules: result.rules, ayanamsa: tr(AYANAMSA_OPTIONS[result.options.ayanamsa]) })}</p>
      </Disclosure>
      <Disclosure title="Rules for your events" note="Houses are counted from the Lagna. K.N. Rao and Krishnamurti schools use other houses for some events.">
        <ul className="divide-y divide-stone-200 text-sm">
          {rows.map((k) => {
            const r = ruleOf(k)
            return (
              <li key={k} className="py-2.5">
                <span className="font-medium text-stone-900">{tr(EVENT_RULES[k].label)}</span>
                <span className="block text-stone-700">
                  {method.method === "parashari" && <>{tr("Houses {list}", { list: list(r.parashari.houses) })}{r.parashari.varga && ` · D${r.parashari.varga.division}: ${tr("Houses {list}", { list: `1, ${r.parashari.varga.house}` })}`}</>}
                  {method.method === "kp" && (r.kp ? `${tr("Houses {list}", { list: list(r.kp.houses) })} · ${tr("Cusp {n}", { n: r.kp.cusp })}` : tr("No rule"))}
                  {method.method === "jaimini" && (r.jaimini ? `${r.jaimini.karaka} · ${tr("House {n} from the Dasha sign", { n: r.jaimini.house })}` : tr("No rule"))}
                </span>
              </li>
            )
          })}
        </ul>
      </Disclosure>
      {(p || ruling) && (
        <Disclosure title="Traditional checks, for reference" note="These don't change the result.">
          {p && <p className="max-w-3xl text-sm text-stone-700"><strong className="font-semibold text-stone-900">{tr("Pranapada")}:</strong> {tr("{sign}, house {n}.", { sign: tr(p.sign), n: p.house })} {tr(p.listed === "yes" ? "Parashara lists this house as auspicious." : p.listed === "disputed" ? "Editions of the text differ on this house." : "Parashara doesn't list this house as auspicious.")} {tr("The verses speak of an auspicious birth, not of a correct birth time.")}</p>}
          {ruling && <p className="max-w-3xl text-sm text-stone-700"><strong className="font-semibold text-stone-900">{tr("KP ruling planets")}:</strong> {ruling.planets.map((x) => tr(x)).join(", ")}. {tr("Taken for the birthplace at the moment of calculation.")}</p>}
        </Disclosure>
      )}
      <Disclosure title="Sources">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-stone-700">
          {Object.values(SOURCES).map((s) => <li key={s.title}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="rounded underline underline-offset-2 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-amber-600">{s.title}</a> : s.title}</li>)}
        </ul>
      </Disclosure>
    </div>
  )
}

function SaveDialog({ request, onClose }: { request: RectificationInput; onClose: () => void }) {
  const tr = useTr()
  const router = useRouter()
  const [label, setLabel] = useState(request.birth.name.slice(0, 80))
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      const saved = await saveReport(request, label.trim())
      dropDraft()
      router.push(`/birth-time-rectification/${saved.id}`)
    } catch (e) {
      setProblem(message(e))
      setBusy(false)
    }
  }
  return (
    <Dialog title="Save report" onClose={onClose}>
      <form onSubmit={save}>
        <FormField label="Name of the report">{(p) => <input {...p} type="text" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} className={CONTROL} />}</FormField>
        <div className="mt-3"><Tick checked={agreed} onChange={setAgreed}>{tr("Keep the birth details, my life events and notes in my account. Only I can see them, and I can delete them at any time.")}</Tick></div>
        {problem && <p role="alert" className="mt-3 text-sm text-red-700">{tr(problem)}</p>}
        <Btn type="submit" busy={busy} disabled={!agreed || !label.trim()} className="mt-4 w-full">{tr("Save report")}</Btn>
      </form>
    </Dialog>
  )
}

/** The owner's own decision, kept beside the original time. */
function Confirm({ saved, request, result, method, window, onSaved }: { saved: SavedRectification; request: RectificationInput; result: RectificationResult; method: MethodResult; window: TimeWindow; onSaved: (s: SavedRectification) => void }) {
  const tr = useTr()
  const router = useRouter()
  const { user } = useAuth()
  const [choice, setChoice] = useState({ date: window.best.date, time: window.best.time })
  const [asking, setAsking] = useState<"confirm" | "delete" | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { start, end } = result.window
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      setAsking(null)
    } catch (e) {
      setProblem(message(e))
    }
    setBusy(false)
  }
  const use = (date: string, time: string, name: string) =>
    act(async () => {
      openAndKeep(await astroAPI.generateChart({ ...request.birth, name, date, time }, result.options), user!.id)
      router.push("/dashboard")
    })
  const done = saved.confirmed
  return (
    <Panel title="Your decision" note="Your original birth details are never changed. A time you choose is kept beside them.">
      {done ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <p className="text-stone-700">{tr("Your chosen time")}<strong className="block text-2xl font-semibold tabular-nums text-stone-900">{formatBirthDate(done.date)}, {done.time}</strong><span className="text-sm">{tr("Chosen on {date}", { date: formatDay(done.at, ZONE) })}</span></p>
          <div className="flex flex-wrap gap-2">
            <Btn busy={busy} onClick={() => use(done.date, done.time, `${request.birth.name.slice(0, 105)} (rectified)`)}>{tr("Use in Kundli and other tools")}<ArrowRight aria-hidden /></Btn>
            {result.recorded && <Btn tone="plain" disabled={busy} onClick={() => use(result.recorded!.date, result.recorded!.time, request.birth.name)}>{tr("Open original Kundli")}</Btn>}
            <Btn tone="plain" disabled={busy} onClick={() => act(async () => onSaved(await confirmTime(saved.id, null)))}>{tr("Take back")}</Btn>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Btn onClick={() => setAsking("confirm")}>{tr("Choose a time…")}</Btn>
          <p className="text-sm text-stone-600">{tr("You can leave it open. The report stays saved.")}</p>
        </div>
      )}
      {problem && !asking && <p role="alert" className="mt-3 text-sm text-red-700">{tr(problem)}</p>}
      <div className="mt-4 border-t border-stone-200 pt-3"><Btn tone="danger" onClick={() => setAsking("delete")}>{tr("Delete report")}</Btn></div>

      {asking === "confirm" && (
        <Dialog title="Choose a time" onClose={() => setAsking(null)}>
          <p className="text-sm text-stone-700">{tr(method.confidence === "inconclusive" ? "This report is inconclusive: no time is supported by the evidence. Choose one only if you have another reason." : "The suggested time is the middle of the best part of the range you opened. Any time in it fits equally well.")}</p>
          <div className="mt-4 grid gap-3">
            {start.date !== end.date && <FormField label="Date">{(p) => <DateInput {...p} min={start.date} max={end.date} value={choice.date} onChange={(date) => setChoice({ ...choice, date })} className={cn(CONTROL, "pl-10")} />}</FormField>}
            <FormField label="Time" hint={<>{tr("Between {from} and {to}", { from: clock(start, 9e9), to: clock(end, 9e9) })}</>}>{(p) => <input {...p} type="time" step={1} value={choice.time} onChange={(e) => setChoice({ ...choice, time: e.target.value })} className={CONTROL} />}</FormField>
            <Tick checked={agreed} onChange={setAgreed}>{tr("I understand that this time is an estimate and may be wrong.")}</Tick>
          </div>
          {problem && <p role="alert" className="mt-3 text-sm text-red-700">{tr(problem)}</p>}
          <Btn busy={busy} disabled={!agreed || !choice.time || !choice.date} className="mt-4 w-full" onClick={() => act(async () => onSaved(await confirmTime(saved.id, choice)))}>{tr("Confirm this time")}</Btn>
        </Dialog>
      )}
      {asking === "delete" && (
        <Dialog title="Delete this report?" onClose={() => setAsking(null)}>
          <p className="text-sm text-stone-700">{tr("The birth details, events and results in it are deleted for good.")}</p>
          {problem && <p role="alert" className="mt-3 text-sm text-red-700">{tr(problem)}</p>}
          <div className="mt-5 flex gap-2">
            <Btn tone="danger" busy={busy} onClick={() => act(async () => (await deleteReport(saved.id), router.push("/birth-time-rectification")))}>{tr("Delete")}</Btn>
            <Btn tone="plain" disabled={busy} onClick={() => setAsking(null)}>{tr("Cancel")}</Btn>
          </div>
        </Dialog>
      )}
    </Panel>
  )
}

export const Waiting = () => (
  <div className="grid min-h-[50vh] place-items-center"><Loader2 className="size-7 animate-spin text-amber-700" aria-hidden /></div>
)
