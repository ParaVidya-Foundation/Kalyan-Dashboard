"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import { m as motion, useInView } from "framer-motion"
import { ChevronLeft, ChevronRight, LocateFixed, ZoomIn } from "lucide-react"
import { DASHA_YEARS, type DashaPeriod, type DashaYearId } from "@/lib/astro/dasha"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { chainAt, contains, daysOf, lifeSpan, progress, remembered, sheetDate, shown, within, type Children, type Span } from "@/lib/viz/dasha-sheet"
import { PLANET_COLORS, tint } from "@/lib/viz/planets"
import { periodPlanet } from "@/lib/viz/read"
import { lengthText } from "./dasha-timeline"

const DAY = 86_400_000
const EASE = [0.22, 1, 0.36, 1] as const
/** How far below the screen a main period is drawn ahead of time. */
const NEAR = 500
const SHEET = { hidden: {}, shown: { transition: { staggerChildren: 0.035 } } }
const CARD = { hidden: { opacity: 0, y: 14, scale: 0.98 }, shown: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.4, ease: EASE } } }
const BUTTON = "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3.5 text-sm font-medium text-gray-900 transition-colors hover:border-amber-400 hover:bg-amber-50 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
const colorOf = (p: DashaPeriod) => PLANET_COLORS[periodPlanet(p)]
const idOf = (path: DashaPeriod[]) => path.map((p) => p.lord + p.start).join("/")

type Props = {
  periods: DashaPeriod[]
  /** Works out the levels a chart doesn't store. */
  getChildren?: Children
  /** Names of the levels, from the main periods down. How many there are is how deep one can look. */
  levels: readonly string[]
  /** Birth instant (ISO), and the length of a dasha year: the sheet ends 120 of them later. */
  birth?: string
  dashaYear?: DashaYearId
}

/**
 * Dashas as in a printed Kundli: one small table for each sub-period with its dates, the next level listed inside.
 * A main period is chosen from the strip; with more levels, a table opens one level deeper.
 */
export function DashaSheet({ periods, getChildren, levels, birth, dashaYear = "julian" }: Props) {
  const tr = useTr()
  const children = useMemo(() => remembered(getChildren), [getChildren])
  const span = useMemo(() => lifeSpan(birth, DASHA_YEARS[dashaYear].days), [birth, dashaYear])
  const main = useMemo(() => shown(periods, span), [periods, span])
  // The server can't know the reader's "now".
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => setNow(Date.now()), [])
  const [picked, setPicked] = useState<DashaPeriod[] | null>(null)
  const [all, setAll] = useState(false)
  const [date, setDate] = useState("")
  useEffect(() => {
    setPicked(null)
    setDate("")
  }, [periods])

  /** With two levels every main period is one table, so all of them fit on one sheet. */
  const flat = levels.length <= 2
  const running = useMemo(() => (now === null ? [] : chainAt(main, now, Math.min(3, levels.length), children)), [main, now, levels.length, children])
  const path = flat ? [] : (picked ?? [running[0] ?? main[0]])
  const top = flat ? (picked?.[0] ?? running[0]) : path[0]
  const asked = date ? Date.parse(`${date}T12:00:00Z`) : NaN
  const outside = date !== "" && !(asked >= main.reduce((a, p) => Math.min(a, Date.parse(p.start)), Infinity) && asked >= span.from && asked < Math.min(span.to, Date.parse(main[main.length - 1].end)))
  const mark = Number.isFinite(asked) && !outside ? asked : now

  const open = (next: DashaPeriod[]) => {
    setPicked(next)
    setAll(false)
    if (flat) document.getElementById(`dasha-${next[0].start}`)?.scrollIntoView({ block: "center", behavior: "smooth" })
  }
  const goTo = (at: number) => {
    const chain = chainAt(main, at, flat ? 1 : Math.max(1, Math.min(path.length, levels.length - 1)), children)
    if (chain.length) open(chain)
  }
  const pickDate = (value: string) => {
    setDate(value)
    const at = Date.parse(`${value}T12:00:00Z`)
    if (at >= span.from && at < span.to) goTo(at)
  }
  // Earlier and later neighbours of what is open.
  const siblings = path.length ? (path.length === 1 ? main : shown(children(path[path.length - 2]), span)) : []
  const place = siblings.indexOf(path[path.length - 1])
  const step = (by: number) => open([...path.slice(0, -1), siblings[place + by]])

  if (!main.length) return null
  return (
    <div className="@container space-y-5">
      {now !== null && running.length > 0 && <Running chain={running} levels={levels} now={now} onOpen={(d) => (setDate(""), open(flat ? [running[0]] : running.slice(0, Math.max(1, Math.min(d, levels.length - 1)))))} />}

      <Strip periods={main} span={span} now={now} birth={birth} picked={all ? undefined : top} onPick={(p) => (setDate(""), open([p]))} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {flat ? (
          <p className="text-sm font-semibold text-gray-900">{tr(levels[0])}</p>
        ) : (
          <nav aria-label={tr("Dasha levels")} className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
            <button type="button" aria-pressed={all} onClick={() => setAll(true)} className={cn("min-h-10 rounded-full px-3 font-medium", all ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-amber-50")}>
              {tr(birth ? "All 120 years" : "All periods")}
            </button>
            {!all &&
              path.map((p, i) => (
                <span key={p.start + i} className="flex items-center gap-1">
                  <ChevronRight className="size-4 text-gray-400" aria-hidden />
                  <button type="button" aria-current={i === path.length - 1 ? "true" : undefined} onClick={() => open(path.slice(0, i + 1))} className={cn("min-h-10 rounded-full px-3 font-medium", i === path.length - 1 ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-amber-50")}>
                    {tr(p.lord)}
                  </button>
                </span>
              ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!flat && !all && (
            <>
              <button type="button" className={BUTTON} disabled={place <= 0} onClick={() => step(-1)} aria-label={tr("Previous")}><ChevronLeft className="size-4" aria-hidden /></button>
              <button type="button" className={BUTTON} disabled={place >= siblings.length - 1} onClick={() => step(1)} aria-label={tr("Next")}><ChevronRight className="size-4" aria-hidden /></button>
            </>
          )}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            {tr("Go to a date")}
            <input type="date" value={date} aria-invalid={outside || undefined} onChange={(e) => pickDate(e.target.value)} className="h-10 rounded-full border border-amber-200 bg-white px-3 text-sm text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500" />
          </label>
          {now !== null && running.length > 0 && (date || all || picked) && (
            <button type="button" className={BUTTON} onClick={() => (setDate(""), goTo(now))}><LocateFixed className="size-4" aria-hidden />{tr("Go to today")}</button>
          )}
        </div>
      </div>
      {outside && <p role="alert" className="text-sm text-red-700">{tr("Choose a date inside these periods.")}</p>}

      {all ? (
        main.map((p, i) => <Later key={p.start} period={p} eager={i < 1} count={shown(children(p), span).length}><Tables parents={[p]} cards={children(p)} span={span} mark={mark} childrenOf={children} onOpen={levels.length > 2 ? open : undefined} deeper={levels.length > 3} /></Later>)
      ) : (
        <div key={flat ? "flat" : idOf(path)}>
          {!flat && (
            <p className="mb-3 text-sm text-gray-700">
              <b className="text-gray-900">{tr(levels[path.length])}</b>
              {" · "}
              {levels.length > path.length + 2 ? tr("Tap a table to look inside it.") : tr(levels[path.length + 1])}
            </p>
          )}
          <Tables parents={path} cards={flat ? main : children(path[path.length - 1])} span={span} mark={mark} childrenOf={children} onOpen={open} deeper={levels.length > path.length + 2} />
        </div>
      )}
    </div>
  )
}

/** What runs now, level by level, with how much of it is over. */
function Running({ chain, levels, now, onOpen }: { chain: DashaPeriod[]; levels: readonly string[]; now: number; onOpen: (depth: number) => void }) {
  const tr = useTr()
  return (
    <div className="grid gap-3 @lg:grid-cols-3">
      {chain.map((p, i) => (
        <motion.button
          key={levels[i] + p.start}
          type="button"
          onClick={() => onOpen(i + 1)}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE, delay: i * 0.08 }}
          whileTap={{ scale: 0.985 }}
          className="rounded-2xl border bg-white p-4 text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          style={{ borderColor: tint(colorOf(p), 0.45), backgroundColor: tint(colorOf(p), 0.07) }}
        >
          <span className="block text-xs text-gray-600">{tr(levels[i])} · {tr("Running now")}</span>
          <span className="mt-0.5 block text-lg font-semibold text-gray-900">{tr(p.lord)}</span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-gray-900/10">
            <motion.span className="block h-full origin-left rounded-full" style={{ backgroundColor: colorOf(p) }} initial={{ scaleX: 0 }} animate={{ scaleX: progress(p, now) }} transition={{ duration: 0.9, ease: EASE, delay: 0.15 + i * 0.08 }} />
          </span>
          <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs tabular-nums text-gray-700">
            <span>{tr("Until {date}", { date: sheetDate(Date.parse(p.end)) })}</span>
            <span>{tr("{length} left", { length: tr(lengthText(Date.parse(p.end) - now)) })}</span>
          </span>
        </motion.button>
      ))}
    </div>
  )
}

/** The main periods side by side: a life at a glance. The strip scrolls by itself, never the page. */
function Strip({ periods, span, now, birth, picked, onPick }: { periods: DashaPeriod[]; span: Span; now: number | null; birth?: string; picked?: DashaPeriod; onPick: (p: DashaPeriod) => void }) {
  const tr = useTr()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = box.current?.querySelector<HTMLElement>("[aria-pressed=true]")
    if (on && box.current) box.current.scrollTo({ left: on.offsetLeft - (box.current.clientWidth - on.offsetWidth) / 2, behavior: "smooth" })
  }, [picked])
  const age = (ms: number) => Math.floor((ms - span.from) / (365.25 * DAY))
  return (
    <div ref={box} className="relative flex snap-x gap-2 overflow-x-auto overscroll-x-contain px-0.5 pb-2 pt-1 [scrollbar-width:thin]">
      {periods.map((p) => {
        const on = picked === p
        const part = within(p, span)!
        const long = part.to - part.from > 400 * DAY
        return (
          <button
            key={p.start + p.lord}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(p)}
            className="relative isolate min-w-24 flex-1 snap-center overflow-hidden rounded-xl border px-3 pb-2.5 pt-2 text-left transition-shadow hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
            style={{ borderColor: tint(colorOf(p), on ? 0.9 : 0.35), backgroundColor: tint(colorOf(p), on ? 0.26 : 0.07) }}
          >
            <span className="block whitespace-nowrap text-sm font-semibold text-gray-900">{tr(p.lord)}</span>
            <span className="block whitespace-nowrap text-xs tabular-nums text-gray-700">{long ? `${new Date(part.from).getUTCFullYear()} – ${new Date(part.to).getUTCFullYear()}` : sheetDate(part.from)}</span>
            {birth && <span className="block whitespace-nowrap text-[11px] tabular-nums text-gray-600">{tr("Age {from} – {to}", { from: age(part.from), to: age(part.to) })}</span>}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-gray-900/5">
              <span className="block h-full origin-left" style={{ backgroundColor: colorOf(p), transform: `scaleX(${now === null ? 0 : progress(p, now)})` }} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** On the 120-year sheet a main period is drawn when it comes near the screen. */
function Later({ period, eager, count, children }: { period: DashaPeriod; eager: boolean; count: number; children: React.ReactNode }) {
  const tr = useTr()
  const ref = useRef<HTMLElement>(null)
  const near = useInView(ref, { once: true, margin: `${NEAR}px 0px` })
  return (
    <section ref={ref} aria-label={tr(period.lord)}>
      <h3 className="mb-3 flex items-center gap-2 border-b border-amber-100 pb-2 text-lg font-semibold text-gray-900">
        <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: colorOf(period) }} />
        {tr(period.lord)}
      </h3>
      {eager || near ? children : <div style={{ height: Math.ceil(count / 3) * 330 }} />}
    </section>
  )
}

type TablesProps = { parents: DashaPeriod[]; cards: DashaPeriod[]; span: Span; mark: number | null; childrenOf: Children; onOpen?: (path: DashaPeriod[]) => void; deeper: boolean }
const Tables = memo(function Tables({ parents, cards, span, mark, childrenOf, onOpen, deeper }: TablesProps) {
  return (
    <motion.div variants={SHEET} initial="hidden" animate="shown" className="grid items-start gap-4 @lg:grid-cols-2 @4xl:grid-cols-3">
      {shown(cards, span).map((p) => (
        <Table key={p.start + p.lord} period={p} parent={parents[parents.length - 1]} rows={childrenOf(p)} span={span} mark={mark} onOpen={deeper && onOpen ? () => onOpen([...parents, p]) : undefined} />
      ))}
    </motion.div>
  )
})

/** One period as in a printed Kundli: its names and days, from and to, and the periods inside it. */
function Table({ period: p, parent, rows, span, mark, onOpen }: { period: DashaPeriod; parent?: DashaPeriod; rows: DashaPeriod[]; span: Span; mark: number | null; onOpen?: () => void }) {
  const tr = useTr()
  const part = within(p, span)!
  const color = colorOf(p)
  const active = contains(p, mark)
  const over = mark !== null && Date.parse(p.end) <= mark
  // Periods of hours are told apart by the time of day.
  const hours = rows.length > 0 && rows.some((r) => Date.parse(r.end) - Date.parse(r.start) < 2 * DAY)
  const title = `${parent ? `${tr(parent.lord)} – ` : ""}${tr(p.lord)}`
  const days = daysOf(p)
  return (
    <motion.article
      id={`dasha-${p.start}`}
      variants={CARD}
      className={cn("group relative scroll-mt-28 overflow-hidden rounded-2xl border bg-white transition-shadow duration-300 hover:shadow-md", active ? "shadow-md ring-2" : "border-gray-200")}
      style={active ? { borderColor: color, ["--tw-ring-color" as string]: tint(color, 0.35) } : undefined}
    >
      <header className="border-t-4 px-4 pb-2 pt-3" style={{ borderColor: color, backgroundColor: tint(color, active ? 0.16 : 0.07) }}>
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-semibold text-gray-900">
            {/* The whole table opens it, by way of its name. */}
            {onOpen ? <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-amber-600">{title}</button> : title}{" "}
            <span className="whitespace-nowrap text-sm font-normal text-gray-700">({days >= 2 ? tr("{days} days", { days }) : tr(lengthText(Date.parse(p.end) - Date.parse(p.start)))})</span>
          </h4>
          {onOpen && <ZoomIn className="mt-1 size-4 shrink-0 text-gray-500 transition-transform duration-300 group-hover:scale-125 group-hover:text-gray-900" aria-hidden />}
        </div>
        <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 text-sm tabular-nums text-gray-900">
          <dt className="text-gray-600">{tr("From")}</dt>
          <dd className="text-right">{sheetDate(part.from, hours)}</dd>
          <dt className="text-gray-600">{tr("To")}</dt>
          <dd className="text-right">{sheetDate(part.to, hours)}</dd>
        </dl>
      </header>
      {rows.length > 0 && (
        <ul className={cn("px-2 py-2 text-[13px] tabular-nums", over && !active && "opacity-75")}>
          {rows.map((r) => {
            const here = within(r, span)
            const on = contains(r, mark)
            return (
              <li key={r.start + r.lord} aria-current={on ? "true" : undefined} className={cn("relative flex items-baseline justify-between gap-2 rounded-lg px-2 py-1", on ? "font-semibold text-gray-900" : "text-gray-800")} style={on ? { backgroundColor: tint(color, 0.18) } : undefined}>
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", on && "motion-safe:animate-pulse")} style={{ backgroundColor: colorOf(r) }} />
                  <span className="truncate">{tr(r.lord)}</span>
                </span>
                {here ? (
                  <span className={cn("shrink-0 text-right", hours && "text-xs")}>{sheetDate(here.from, hours)} – {sheetDate(here.to, hours)}</span>
                ) : (
                  <span className="shrink-0 pr-8 text-gray-500"><span aria-hidden>– –</span><span className="sr-only">{tr(Date.parse(r.end) <= span.from ? "Before birth" : "After 120 years")}</span></span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </motion.article>
  )
}
