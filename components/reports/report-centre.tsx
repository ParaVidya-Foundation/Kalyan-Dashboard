"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"
import { AnimatePresence, m, useReducedMotion } from "framer-motion"
import { BookOpen, Briefcase, CalendarRange, Check, Coins, Download, Eye, FileText, Gem, Grid3x3, Hash, Heart, HeartHandshake, HeartPulse, Hourglass, Loader2, Orbit, RefreshCw, Sparkles, Trash2, TriangleAlert, UserRound, X, type LucideIcon } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import type { BirthChart, BirthInput, ChartOptions } from "@/lib/astro/types"
import { formatBirthDate, formatBirthTime, formatDay } from "@/lib/format-birth"
import { useLocale, useTr } from "@/lib/i18n"
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config"
import { REPORTS, reportInfo, type ReportKind } from "@/lib/reports/catalog"
import { keepInHistory, loadHistory, makeReport, removeFromHistory, type FinishedReport, type MadeReport, type Progress, type ReportOrder } from "@/lib/reports/client"
import { ApiError } from "@/lib/services/http"
import { birthKey, useCurrentChart } from "@/lib/store"
import { cn } from "@/lib/utils"
import { LanguageSelect } from "./language-select"

const KundliPicker = dynamic(() => import("@/components/forms/kundli-picker").then((x) => x.KundliPicker), { ssr: false })
const Preview = dynamic(() => import("./preview").then((x) => x.Preview), { ssr: false })

const ICONS: Record<ReportKind, LucideIcon> = { full: BookOpen, career: Briefcase, wealth: Coins, health: HeartPulse, marriage: Heart, gemstone: Gem, numerology: Hash, loshu: Grid3x3, dasha: Hourglass, transits: Orbit, yearly: CalendarRange, yogas: Sparkles, match: HeartHandshake }
const STAGES: Record<Progress["stage"], string> = { chart: "Calculating the chart", readings: "Writing the readings", pages: "Setting the pages", check: "Checking the finished file", done: "Ready" }
const HOME = "/ai/pdf"
/** The language somebody chose for reports, on this device. Without one, reports follow the site's language. */
const LANGUAGE_KEY = "kalyan-report-language"
/** A draft is made again after this long, so that a report is never dated much earlier than it was asked for. */
const FRESH_MS = 20 * 60_000

type Person = { key: string; input: BirthInput; options?: ChartOptions; chart: BirthChart | null }
type Job = { kinds: ReportKind[]; at: number; of: number; progress: Progress }

const personOf = (chart: BirthChart): Person => {
  const { ayanamsa, nodeType, sunrise, dashaYear } = chart.meta
  return { key: birthKey(chart.input, chart.meta), input: chart.input, options: { ayanamsa, nodeType, sunrise, dashaYear }, chart }
}
function download({ bytes, fileName }: FinishedReport) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }))
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
const problemOf = (e: unknown) => (e instanceof ApiError || (e instanceof Error && /^(Couldn't load|The finished report)/.test(e.message)) ? e.message : "The report couldn't be made. Check your connection and try again.")
const stopped = (e: unknown) => e instanceof DOMException && e.name === "AbortError"

const BUTTON = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 [&_svg]:shrink-0 text-sm font-semibold outline-none transition-[background-color,transform,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
const MAIN = cn(BUTTON, "bg-[#8C1D2C] text-white shadow-[0_10px_24px_-12px_rgba(140,29,44,0.8)] hover:bg-[#741624]")
const PLAIN = cn(BUTTON, "border border-stone-300 bg-white text-stone-800 hover:border-amber-400 hover:bg-amber-50")

export function ReportCentre() {
  const tr = useTr()
  const { user, status: signed } = useAuth()
  const userId = user?.id ?? null
  const { chart, ready } = useCurrentChart()
  const [chosen, setChosen] = useState<Person | null>(null)
  const [partner, setPartner] = useState<Person | null>(null)
  const [picking, setPicking] = useState<1 | 2 | null>(null)
  const [picked, setPicked] = useState<ReportKind[]>(["full"])
  const [separate, setSeparate] = useState(false)
  const [job, setJob] = useState<Job | null>(null)
  const [made, setMade] = useState<FinishedReport[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  /** The report in the preview. A draft has been looked at only: it isn't in the history and isn't downloaded yet. */
  const [open, setOpen] = useState<{ file: FinishedReport; draft: boolean } | null>(null)
  const [turning, setTurning] = useState<number | null>(null)
  const [turnProblem, setTurnProblem] = useState<string | null>(null)
  const site = useLocale()
  const [wanted, setWanted] = useState<Locale | null>(null)
  const language = wanted ?? site
  const [history, setHistory] = useState<MadeReport[] | null>(null)
  const [historyProblem, setHistoryProblem] = useState<string | null>(null)
  /** No history on this site at the moment: the page then says nothing about one. */
  const [without, setWithout] = useState(false)
  const work = useRef<AbortController | null>(null)
  /** Files made in this visit, by their place in the history, so that opening one again takes no time. */
  const files = useRef(new Map<string, FinishedReport>())
  /** Reports calculated a moment ago, so that creating one after its preview, or in another language, takes no time. */
  const drafts = useRef(new Map<string, FinishedReport>())
  const result = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()

  const current = useMemo(() => (chart ? personOf(chart) : null), [chart])
  const person = chosen ?? current
  const needsPartner = picked.includes("match")
  const canMake = !!person && picked.length > 0 && (!needsPartner || !!partner)

  const readHistory = useCallback(async () => {
    setHistoryProblem(null)
    try {
      setHistory(await loadHistory())
      setWithout(false)
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) return setWithout(true)
      setHistoryProblem(problemOf(e))
    }
  }, [])
  useEffect(() => {
    files.current.clear()
    setHistory(null)
    if (userId) void readHistory()
  }, [userId, readHistory])
  useEffect(() => () => work.current?.abort(), [])
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_KEY)
      setWanted(LOCALES.find((l) => l === saved) ?? null)
    } catch {}
  }, [])
  const speak = (next: Locale) => {
    setWanted(next)
    try {
      localStorage.setItem(LANGUAGE_KEY, next)
    } catch {}
  }

  const toggle = (kind: ReportKind) =>
    setPicked((now) => {
      if (now.includes(kind)) return now.filter((k) => k !== kind)
      if (kind === "full") return ["full", ...now.filter((k) => k === "match")]
      // The full report holds every chapter but match making, so another choice takes its place.
      return [...(kind === "match" ? now : now.filter((k) => k !== "full")), kind]
    })

  const keep = (id: string, file: FinishedReport) => {
    files.current.set(id, file)
    const oldest = files.current.keys().next().value
    if (files.current.size > 8 && oldest) files.current.delete(oldest)
  }

  /** One file for the chosen people, from the draft of a moment ago when there is one. */
  async function build(kinds: ReportKind[], signal: AbortSignal, onProgress: (p: Progress) => void) {
    const second = kinds.includes("match") ? partner : null
    const key = JSON.stringify([kinds, person!.key, person!.input.name, second?.key, second?.input.name])
    const last = drafts.current.get(key)
    const from = last && Date.now() - last.at.getTime() < FRESH_MS ? last : undefined
    const file = await makeReport({ kinds, input: person!.input, options: person!.options, partner: second?.input ?? null }, { chart: person!.chart, locale: language, from, signal, onProgress })
    drafts.current.delete(key)
    drafts.current.set(key, file)
    const oldest = drafts.current.keys().next().value
    if (drafts.current.size > 4 && oldest) drafts.current.delete(oldest)
    return file
  }
  const chosenOrder = () => REPORTS.map((r) => r.id).filter((k) => picked.includes(k))

  async function look() {
    if (!canMake) return
    const control = (work.current = new AbortController())
    const kinds = chosenOrder()
    setProblem(null)
    try {
      setOpen({ file: await build(kinds, control.signal, (progress) => setJob({ kinds, at: 0, of: 1, progress })), draft: true })
    } catch (e) {
      if (!stopped(e)) setProblem(problemOf(e))
    } finally {
      setJob(null)
      work.current = null
    }
  }

  /** The open report in another language. */
  async function turn(next: Locale) {
    if (!open || turning !== null || open.file.locale === next) return
    const control = (work.current = new AbortController())
    setTurnProblem(null)
    setTurning(0)
    try {
      const file = await makeReport(open.file.order, { from: open.file, locale: next, signal: control.signal, onProgress: (p) => setTurning(p.share) })
      speak(next)
      setOpen((now) => now && { ...now, file })
      if (!open.draft) setMade((list) => list.map((f) => (f.doc === file.doc ? file : f)))
    } catch (e) {
      if (!stopped(e)) setTurnProblem(problemOf(e))
    } finally {
      setTurning(null)
      work.current = null
    }
  }
  const closePreview = () => {
    if (turning !== null) work.current?.abort()
    setTurnProblem(null)
    setOpen(null)
  }

  async function make() {
    if (!person || !canMake) return
    const control = (work.current = new AbortController())
    const order = chosenOrder()
    const jobs = separate && order.length > 1 ? order.map((k) => [k]) : [order]
    setProblem(null)
    setMade([])
    let unsaved = false
    try {
      for (const [at, kinds] of jobs.entries()) {
        const file = await build(kinds, control.signal, (progress) => setJob({ kinds, at, of: jobs.length, progress }))
        setMade((list) => [...list, file])
        if (!at) requestAnimationFrame(() => result.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }))
        if (userId && !without)
          await keepInHistory(file)
            .then((line) => {
              keep(line.id, file)
              setHistory((list) => [line, ...(list ?? []).filter((x) => x.id !== line.id)])
            })
            .catch(() => (unsaved = true))
      }
      if (unsaved) setProblem("Your report is ready, but it couldn't be added to your history.")
    } catch (e) {
      if (!stopped(e)) setProblem(problemOf(e))
    } finally {
      setJob(null)
      work.current = null
    }
  }

  return (
    <div className="@container mx-auto w-full max-w-7xl pb-10">
      <header className="motion-safe:animate-[rise_.5s_cubic-bezier(.16,1,.3,1)_both]">
        <h1 className="text-3xl font-semibold tracking-tight text-stone-900 @2xl:text-4xl">{tr("PDF Report Centre")}</h1>
        <p className="mt-2 max-w-2xl text-pretty text-stone-600">{tr("Choose a kundli and the reports you want. Every page is calculated from the birth details, and every reading names its source.")}</p>
      </header>

      <div className="mt-7 grid items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="@container min-w-0 space-y-7">
          <PersonBar person={person} ready={ready} onChange={() => setPicking(1)} />
          <fieldset disabled={!!job} className="min-w-0">
            <legend className="mb-3 text-lg font-semibold text-stone-900">{tr("Choose your reports")}</legend>
            <FullCard on={picked.includes("full")} onToggle={() => toggle("full")} />
            <ul className="mt-4 grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-3">
              {REPORTS.slice(1).map((r, i) => (
                <li key={r.id} className="motion-safe:animate-[rise_.45s_cubic-bezier(.16,1,.3,1)_both]" style={{ animationDelay: `${60 + i * 25}ms` }}>
                  <KindCard kind={r.id} on={picked.includes(r.id)} onToggle={() => toggle(r.id)} />
                </li>
              ))}
            </ul>
          </fieldset>
          {(signed === "guest" || (!without && (history || historyProblem))) && <History signedIn={signed === "signed-in"} guest={signed === "guest"} list={history} problem={historyProblem} files={files.current} language={language} keep={keep} onOpen={(file) => setOpen({ file, draft: false })} onRetry={readHistory} onChange={setHistory} onAgain={(x) => { setChosen({ key: birthKey(x.input, x.options), input: x.input, options: x.options, chart: null }); if (x.partner) setPartner({ key: birthKey(x.partner, x.options), input: x.partner, chart: null }); setPicked(x.kinds); window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }) }} />}
        </div>

        <aside ref={result} className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-10 lg:bottom-3 rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-[0_24px_60px_-28px_rgba(120,60,10,0.45)] backdrop-blur @4xl:bottom-auto @4xl:top-[calc(var(--header-h,64px)+1rem)]" aria-label={tr("Your report")}>
          {!job && (made.length > 0 || problem) && (
            <button type="button" onClick={() => { setMade([]); setProblem(null) }} aria-label={tr("Close")} title={tr("Close")} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-stone-600 outline-none transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500">
              <X aria-hidden className="size-5" />
            </button>
          )}
          <h2 className="hidden text-lg font-semibold text-stone-900 @4xl:block">{tr("Your report")}</h2>
          <p className="pr-9 text-sm text-stone-700 @4xl:mt-2 @4xl:pr-0">
            {picked.length ? picked.map((k) => tr(reportInfo(k).name)).join(", ") : tr("Nothing chosen yet.")}
          </p>
          {picked.length > 1 && (
            <div role="radiogroup" aria-label={tr("How to make them")} className="mt-3 grid grid-cols-2 rounded-xl bg-stone-100 p-1 text-sm font-medium">
              {[false, true].map((each) => (
                <button key={String(each)} type="button" role="radio" aria-checked={separate === each} disabled={!!job} onClick={() => setSeparate(each)} className={cn("min-h-10 rounded-lg px-2 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-amber-500", separate === each ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900")}>
                  {tr(each ? "Separate PDFs" : "One PDF")}
                </button>
              ))}
            </div>
          )}
          {needsPartner && (
            <button type="button" disabled={!!job} onClick={() => setPicking(2)} className={cn(PLAIN, "mt-3 w-full justify-start text-left")}>
              <HeartHandshake aria-hidden className="size-4 shrink-0 text-[#8C1D2C]" />
              <span className="min-w-0 truncate">{partner ? tr("With {name}", { name: partner.input.name }) : tr("Choose the second person")}</span>
            </button>
          )}
          <LanguageSelect value={language} disabled={!!job} onChange={speak} className="mt-3" />

          <div className="mt-3" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {job ? (
                <m.div key="job" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                  <Meter job={job} onStop={() => work.current?.abort()} />
                </m.div>
              ) : (
                <m.div key="make" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="flex flex-wrap gap-2">
                  <button type="button" disabled={!canMake} onClick={look} className={cn(PLAIN, "flex-1")}><Eye aria-hidden className="size-4" />{tr("Preview")}</button>
                  <button type="button" disabled={!canMake} onClick={make} className={cn(MAIN, "flex-[2]")}><FileText aria-hidden className="size-4" />{tr(separate && picked.length > 1 ? "Create reports" : "Create report")}</button>
                </m.div>
              )}
            </AnimatePresence>
          </div>
          {problem && (
            <p role="alert" className="mt-3 flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-stone-800">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-800" />
              {tr(problem)}
            </p>
          )}
          {made.length > 0 && (
            <ul className="mt-4 max-h-[45dvh] space-y-3 overflow-y-auto [scrollbar-width:thin]">
              {made.map((file) => (
                <li key={file.order.kinds.join()} className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 motion-safe:animate-[rise_.4s_cubic-bezier(.16,1,.3,1)_both]">
                  <p className="flex items-start gap-2 text-sm font-semibold text-stone-900">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                    <span>{file.order.kinds.length > 1 ? tr("Combined Report") : tr(reportInfo(file.order.kinds[0]).name)}<span className="block text-xs font-normal text-stone-600">{tr("{n} pages", { n: file.pages })}, {Math.round(file.bytes.length / 1024)} KB{file.checked && <>, {tr("checked")}</>}{file.locale !== "en" && <span lang={file.locale} className="block">{LOCALE_NAMES[file.locale]}</span>}</span></span>
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setOpen({ file, draft: false })} className={PLAIN}><Eye aria-hidden className="size-4" />{tr("Preview")}</button>
                    <button type="button" onClick={() => download(file)} className={MAIN}><Download aria-hidden className="size-4" />{tr("Download")}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 hidden text-xs leading-relaxed text-stone-600 @4xl:block">
            {tr("The PDF is made on your device and isn't uploaded.")}{" "}
            {language !== "en" && <>{tr("Names and places stay as you typed them.")}{" "}</>}
            {userId && !without && tr("Your history keeps the birth details and the kind of report, so that you can make it again.")}
          </p>
        </aside>
      </div>

      {picking && (
        <KundliPicker
          person={picking} next={HOME} note={tr(picking === 1 ? "Whose report shall we make?" : "Who shall we compare with?")}
          selected={(picking === 1 ? person : partner)?.key ?? null} taken={(picking === 1 ? (needsPartner ? partner : null) : person)?.key ?? null}
          onPick={(k) => { (picking === 1 ? setChosen : setPartner)({ key: k.key, input: k.input, options: k.options, chart: null }); setPicking(null) }}
          onClose={() => setPicking(null)}
        />
      )}
      {open && <Preview file={open.file} turning={turning} problem={turnProblem} onLanguage={turn} onCreate={open.draft ? () => { setOpen(null); void make() } : undefined} onDownload={() => download(open.file)} onClose={closePreview} />}
    </div>
  )
}

function PersonBar({ person, ready, onChange }: { person: Person | null; ready: boolean; onChange: () => void }) {
  const tr = useTr()
  if (!ready) return <div aria-hidden className="h-[5.5rem] rounded-3xl bg-stone-100 motion-safe:animate-pulse" />
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl border border-stone-200 bg-gradient-to-r from-amber-50/80 to-white p-4 @2xl:px-5">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-[#8C1D2C] shadow-sm ring-1 ring-amber-200"><UserRound className="size-6" /></span>
      <div className="min-w-0 flex-1 basis-40">
        {person ? (
          <>
            <p className="truncate text-base font-semibold text-stone-900">{person.input.name}</p>
            <p className="text-sm text-stone-600">{formatBirthDate(person.input.date)}, {formatBirthTime(person.input.time)}, {person.input.place.name}</p>
          </>
        ) : (
          <>
            <p className="font-semibold text-stone-900">{tr("No kundli chosen")}</p>
            <p className="text-sm text-stone-600">{tr("Choose a saved kundli, or create one first.")}</p>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {!person && <Link href="/" className={PLAIN}>{tr("Create a kundli")}</Link>}
        <button type="button" onClick={onChange} className={PLAIN}>{tr(person ? "Change" : "Choose")}</button>
      </div>
    </section>
  )
}

const CARD = "group relative flex h-full w-full cursor-pointer rounded-2xl border bg-white text-left transition-[border-color,box-shadow,transform,background-color] duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500 has-[:focus-visible]:ring-offset-2 has-[:disabled]:cursor-default has-[:disabled]:opacity-70"
const look = (on: boolean) => (on ? "border-[#8C1D2C] bg-[#FFFBF5] shadow-[0_12px_30px_-18px_rgba(140,29,44,0.6)]" : "border-stone-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_14px_30px_-20px_rgba(120,60,10,0.5)] motion-reduce:hover:translate-y-0")
const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full border transition-colors duration-200", on ? "border-[#8C1D2C] bg-[#8C1D2C] text-white" : "border-stone-300 text-transparent")}>
    <Check className={cn("size-3.5 transition-transform duration-200", on ? "scale-100" : "scale-50")} strokeWidth={3} />
  </span>
)
const Includes = ({ items }: { items: ReactNode[] }) => (
  <ul className="mt-3 flex flex-wrap gap-1.5">{items.map((x, i) => <li key={i} className="rounded-full bg-amber-100/70 px-2.5 py-1 text-xs text-stone-700">{x}</li>)}</ul>
)

function FullCard({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const tr = useTr()
  const r = REPORTS[0]
  return (
    <label className={cn(CARD, look(on), "items-center gap-5 p-4 @2xl:p-5")}>
      <input type="checkbox" checked={on} onChange={onToggle} className="sr-only" />
      <Image src="/images/report-cover.webp" alt="" width={480} height={679} priority sizes="112px" className="w-20 shrink-0 rounded-md shadow-[0_14px_28px_-14px_rgba(60,20,10,0.7)] transition-transform duration-300 group-hover:-rotate-2 motion-reduce:group-hover:rotate-0 @2xl:w-28" />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3"><span className="font-playfair text-xl font-semibold text-stone-900 @2xl:text-2xl">{tr(r.name)}</span><Tick on={on} /></span>
        <span className="mt-1.5 block text-pretty text-sm leading-relaxed text-stone-600">{tr(r.summary)}</span>
        <Includes items={r.includes.map((x) => tr(x))} />
      </span>
    </label>
  )
}
function KindCard({ kind, on, onToggle }: { kind: ReportKind; on: boolean; onToggle: () => void }) {
  const tr = useTr()
  const r = reportInfo(kind)
  const Icon = ICONS[kind]
  return (
    <label className={cn(CARD, look(on), "flex-col p-4")}>
      <input type="checkbox" checked={on} onChange={onToggle} className="sr-only" />
      <span className="flex w-full items-start justify-between gap-3">
        <span aria-hidden className={cn("grid size-10 place-items-center rounded-xl transition-colors duration-200", on ? "bg-[#8C1D2C] text-white" : "bg-amber-100/80 text-[#8C1D2C]")}><Icon className="size-5" /></span>
        <Tick on={on} />
      </span>
      <span className="mt-3 block font-semibold text-stone-900">{tr(r.name)}</span>
      <span className="mt-1 block flex-1 text-pretty text-sm leading-relaxed text-stone-600">{tr(r.summary)}</span>
      <Includes items={r.includes.map((x) => tr(x))} />
    </label>
  )
}

function Meter({ job, onStop }: { job: Job; onStop: () => void }) {
  const tr = useTr()
  const percent = Math.round(((job.at + job.progress.share) / job.of) * 100)
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="min-w-0 font-medium text-stone-900">
          {tr(STAGES[job.progress.stage])}
          {job.of > 1 && <span className="block truncate text-xs font-normal text-stone-600">{tr("{n} of {total}", { n: job.at + 1, total: job.of })}: {job.kinds.map((k) => tr(reportInfo(k).name)).join(", ")}</span>}
        </p>
        <span className="tabular-nums text-stone-700">{percent}%</span>
      </div>
      <div role="progressbar" aria-label={tr("Making the report")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-2 overflow-hidden rounded-full bg-white ring-1 ring-amber-200">
        <div className="h-full origin-left rounded-full bg-gradient-to-r from-amber-400 to-[#8C1D2C] transition-transform duration-300 ease-out" style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <button type="button" onClick={onStop} className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-medium text-stone-700 outline-none hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500"><X aria-hidden className="size-4" />{tr("Cancel")}</button>
    </div>
  )
}

function History({ signedIn, guest, list, problem, files, language, keep, onOpen, onRetry, onChange, onAgain }: { signedIn: boolean; guest: boolean; list: MadeReport[] | null; problem: string | null; files: Map<string, FinishedReport>; language: Locale; keep: (id: string, file: FinishedReport) => void; onOpen: (f: FinishedReport) => void; onRetry: () => void; onChange: (list: MadeReport[]) => void; onAgain: (x: MadeReport) => void }) {
  const tr = useTr()
  const [busy, setBusy] = useState<{ id: string; share: number } | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [wrong, setWrong] = useState<{ id: string; text: string } | null>(null)
  const [all, setAll] = useState(false)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

  /** The file from this visit, or the same report built again for the day it was made, in the language chosen for reports. */
  async function use(x: MadeReport, then: (f: FinishedReport) => void) {
    setWrong(null)
    const here = files.get(x.id)
    if (here?.locale === language) return then(here)
    setBusy({ id: x.id, share: 0 })
    try {
      const order: ReportOrder = { kinds: x.kinds, input: x.input, options: x.options, partner: x.partner }
      const file = await makeReport(order, { now: here?.at ?? new Date(x.madeAt), from: here, locale: language, onProgress: (p) => setBusy({ id: x.id, share: p.share }) })
      keep(x.id, file)
      then(file)
    } catch (e) {
      setWrong({ id: x.id, text: problemOf(e) })
    } finally {
      setBusy(null)
    }
  }
  async function remove(x: MadeReport) {
    setAsking(null)
    setWrong(null)
    setBusy({ id: x.id, share: 0 })
    try {
      // Already gone, for example from another device: that is what was asked for.
      await removeFromHistory(x.id).catch((e) => { if (!(e instanceof ApiError && e.status === 404)) throw e })
      files.delete(x.id)
      onChange((list ?? []).filter((y) => y.id !== x.id))
    } catch (e) {
      setWrong({ id: x.id, text: problemOf(e) })
    } finally {
      setBusy(null)
    }
  }
  const icon = "grid size-11 place-items-center rounded-xl text-stone-600 outline-none transition-colors hover:bg-amber-100/70 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:pointer-events-none disabled:opacity-40"
  const shown = all ? list : list?.slice(0, 6)
  const quiet = "rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 px-5 py-7 text-center text-sm text-stone-600"
  return (
    <section aria-labelledby="report-history">
      <h2 id="report-history" className="mb-3 text-lg font-semibold text-stone-900">{tr("Report history")}</h2>
      {guest ? (
        <p className={quiet}><Link href={`/login?next=${HOME}`} className="font-medium text-stone-900 underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-amber-500">{tr("Sign in")}</Link> {tr("to keep a private history of your reports.")}</p>
      ) : problem && !list ? (
        <div role="alert" className={quiet}><p>{tr(problem)}</p><button type="button" onClick={onRetry} className={cn(PLAIN, "mt-3")}>{tr("Try again")}</button></div>
      ) : !signedIn || !list ? (
        <div aria-hidden className="space-y-2">{[0, 1].map((i) => <div key={i} className="h-[4.5rem] rounded-2xl bg-stone-100 motion-safe:animate-pulse" />)}</div>
      ) : !list.length ? (
        <p className={quiet}>{tr("Reports you make will be listed here. Only you can see them.")}</p>
      ) : (
        <>
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {shown!.map((x) => {
                const Icon = x.kinds.length > 1 ? FileText : ICONS[x.kinds[0]]
                const at = busy?.id === x.id ? busy : null
                const name = x.kinds.length > 1 ? tr("Combined Report") : tr(reportInfo(x.kinds[0]).name)
                return (
                  <m.li key={x.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.22 }} className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white px-3 py-2.5 @2xl:px-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100/80 text-[#8C1D2C]"><Icon className="size-5" /></span>
                      <div className="min-w-0 flex-1 basis-44">
                        <p className="truncate text-sm font-semibold text-stone-900" title={x.kinds.map((k) => tr(reportInfo(k).name)).join(", ")}>{name}: {x.partner ? `${x.input.name}, ${x.partner.name}` : x.input.name}</p>
                        <p className="text-xs text-stone-600">{formatDay(x.madeAt, zone)}, {tr("{n} pages", { n: x.pages })}{!x.current && <> · {tr("Kalyan's rules have changed since")}</>}</p>
                      </div>
                      {asking === x.id ? (
                        <div className="flex items-center gap-2 text-sm">
                          <span className="text-stone-700">{tr("Delete this entry?")}</span>
                          <button type="button" autoFocus onClick={() => remove(x)} className={cn(BUTTON, "min-h-10 bg-red-700 px-3 text-white hover:bg-red-800")}>{tr("Delete")}</button>
                          <button type="button" onClick={() => setAsking(null)} className={cn(PLAIN, "min-h-10 px-3")}>{tr("Cancel")}</button>
                        </div>
                      ) : at ? (
                        <span className="grid size-11 place-items-center text-stone-600"><Loader2 aria-label={tr("Making the report")} className="size-5 motion-safe:animate-spin" /></span>
                      ) : (
                        <div className="flex">
                          <button type="button" disabled={!!busy} onClick={() => use(x, onOpen)} aria-label={`${tr("Preview")}: ${name}`} title={tr("Preview")} className={icon}><Eye aria-hidden className="size-5" /></button>
                          <button type="button" disabled={!!busy} onClick={() => use(x, download)} aria-label={`${tr("Download")}: ${name}`} title={tr("Download")} className={icon}><Download aria-hidden className="size-5" /></button>
                          <button type="button" disabled={!!busy} onClick={() => onAgain(x)} aria-label={`${tr("Make it again for today")}: ${name}`} title={tr("Make it again for today")} className={icon}><RefreshCw aria-hidden className="size-5" /></button>
                          <button type="button" disabled={!!busy} onClick={() => setAsking(x.id)} aria-label={`${tr("Delete")}: ${name}`} title={tr("Delete")} className={icon}><Trash2 aria-hidden className="size-5" /></button>
                        </div>
                      )}
                    </div>
                    {wrong?.id === x.id && <p role="alert" className="mt-2 text-sm text-red-800">{tr(wrong.text)}</p>}
                    {at && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-[#8C1D2C] transition-transform duration-300" style={{ transform: `scaleX(${at.share})` }} />}
                  </m.li>
                )
              })}
            </AnimatePresence>
          </ul>
          {list.length > 6 && <button type="button" onClick={() => setAll(!all)} className={cn(PLAIN, "mt-3")}>{tr(all ? "Show fewer" : "Show all")}</button>}
        </>
      )}
    </section>
  )
}
