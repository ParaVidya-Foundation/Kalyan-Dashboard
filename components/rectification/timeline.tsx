"use client"

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react"
import { m } from "framer-motion"
import type { MethodResult, Moment, RectificationResult, TimeWindow } from "@/lib/astro/rectification/engine"
import type { RectificationInput } from "@/lib/astro/rectification/schema"
import { utcToZoned } from "@/lib/astro/time"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const H = 100
const LANES = ["D1", "D9", "D10"] as const
const MIN = 60_000
const two = (n: number) => String(Math.floor(n)).padStart(2, "0")

/** Seconds only where they mean something: a stretch of hours isn't known to the second. */
export const clock = (at: Moment, seconds: number) => (seconds < 180 ? at.time : at.time.slice(0, 5))
export const span = (w: TimeWindow) => `${clock(w.start, w.seconds)} – ${clock(w.end, w.seconds)}`
/** Sign of a chart's ascendant at a minute of the stretch. */
const signAt = (r: RectificationResult, what: string, minute: number) => r.changes.filter((c) => c.what === what && c.minute <= minute).at(-1)?.to ?? r.starts[what]

/**
 * How well each possible time fits, and where the ascendants change. Move over it or use the arrow keys to read a
 * time; press a marked range to open it. The same numbers are in the tables below it.
 */
export function Timeline({ result, method, birth, picked, onPick }: { result: RectificationResult; method: MethodResult; birth: RectificationInput["birth"]; picked: number; onPick: (window: number) => void }) {
  const tr = useTr()
  const total = result.window.minutes
  const [at, setAt] = useState<number | null>(null)
  const start = Date.parse(result.window.start.utc)
  const wall = (minute: number) => {
    const ms = start + minute * MIN
    const z = typeof birth.utcOffsetMinutes === "number" ? utcToZoned(new Date(ms + birth.utcOffsetMinutes * MIN), "UTC") : utcToZoned(new Date(ms), birth.place.timezone)
    return `${two(z.hour)}:${two(z.minute)}`
  }
  const { line, area, zero, low, high } = useMemo(() => {
    const t = method.timeline
    const high = Math.max(5, ...t)
    const low = Math.min(-5, ...t)
    const y = (v: number) => ((high - v) / (high - low)) * H
    const line = t.map((v, i) => `${i ? "L" : "M"}${i} ${y(v).toFixed(2)}L${i + 1} ${y(v).toFixed(2)}`).join("")
    return { line, area: `${line}L${t.length} ${y(0)}L0 ${y(0)}Z`, zero: y(0), low, high }
  }, [method])
  const bins = method.timeline.length
  const pct = (minute: number) => `${(minute / total) * 100}%`
  const minuteOf = (utc: string) => (Date.parse(utc) - start) / MIN
  const lanes = useMemo(
    () =>
      LANES.map((what) => {
        const stops = [{ minute: 0, to: result.starts[what] }, ...result.changes.filter((c) => c.what === what)]
        return { what, parts: stops.map((s, i) => ({ from: s.minute, to: stops[i + 1]?.minute ?? total, sign: s.to })) }
      }),
    [result, total],
  )
  const move = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(total, ((e.clientX - box.left) / box.width) * total)))
  }
  const windowAt = (minute: number) => method.windows.findIndex((w) => minute >= minuteOf(w.start.utc) - total / 100 && minute <= minuteOf(w.end.utc) + total / 100)
  const choose = (minute: number) => {
    const w = windowAt(minute)
    if (w >= 0) onPick(w)
  }
  const keys = (e: KeyboardEvent) => {
    const step = total / (e.shiftKey ? 12 : 60)
    const now = at ?? minuteOf(method.windows[picked].best.utc)
    const to = { ArrowRight: now + step, ArrowLeft: now - step, Home: 0, End: total }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      setAt(Math.max(0, Math.min(total, to)))
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      choose(now)
    }
  }
  const shown = at ?? minuteOf(method.windows[picked].best.utc)
  const score = method.timeline[Math.min(bins - 1, Math.floor((shown / total) * bins))]
  const signs = LANES.map((l) => `${l} ${tr(signAt(result, l, shown))}`).join(" · ")
  const points = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}`
  const recorded = result.recorded && minuteOf(result.recorded.utc)

  return (
    <div>
      {/* Always there, so the page doesn't jump while the pointer moves. */}
      <p className="mb-3 flex min-h-12 flex-wrap items-baseline gap-x-3 rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-700">
        <strong className="text-base tabular-nums text-stone-900">{wall(shown)}</strong>
        <span className="tabular-nums">{tr("{n} points", { n: points(score) })}</span>
        <span>{signs}</span>
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={tr("Possible birth times")}
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${wall(shown)}, ${tr("{n} points", { n: points(score) })}, ${signs}`}
        onKeyDown={keys}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
        onPointerDown={move}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          choose(((e.clientX - box.left) / box.width) * total)
        }}
        className="relative cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-4"
      >
        <div className="relative h-44 border-b border-stone-300 sm:h-52">
          {method.windows.map((w, i) => (
            <span key={w.start.utc} aria-hidden className={cn("absolute inset-y-0 min-w-1.5 rounded-t transition-colors", i === picked ? "bg-amber-300/60" : "bg-amber-200/40")} style={{ left: pct(minuteOf(w.start.utc)), width: pct(w.seconds / 60) }}>
              <span className={cn("absolute left-1/2 top-1 grid size-5 -translate-x-1/2 place-items-center rounded-full text-[11px] font-semibold", i === picked ? "bg-stone-900 text-white" : "bg-white text-stone-800 ring-1 ring-stone-300")}>{i + 1}</span>
            </span>
          ))}
          <svg viewBox={`0 0 ${bins} ${H}`} preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 top-7 h-[calc(100%-1.75rem)] w-full overflow-visible" aria-hidden>
            <line x1={0} x2={bins} y1={zero} y2={zero} stroke="#a8a29e" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <m.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} key={method.method}>
              <path d={area} fill="#b45309" fillOpacity={0.12} />
              <path d={line} fill="none" stroke="#b45309" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </m.g>
          </svg>
          {recorded !== null && (
            <span aria-hidden className="absolute inset-y-0 border-l-2 border-dashed border-stone-700" style={{ left: pct(recorded) }}>
              <span className={cn("absolute bottom-1 whitespace-nowrap rounded bg-white/90 px-1 text-[11px] font-medium text-stone-800", recorded > total * 0.75 ? "right-1" : "left-1")}>{tr("Original time")}</span>
            </span>
          )}
          <span aria-hidden className="pointer-events-none absolute left-0 top-7 bg-white/80 pr-1 text-[11px] tabular-nums text-stone-600">{points(high)}</span>
          <span aria-hidden className="pointer-events-none absolute bottom-0 left-0 bg-white/80 pr-1 text-[11px] tabular-nums text-stone-600">{points(low)}</span>
        </div>
        <div className="mt-2 space-y-1.5" aria-hidden>
          {lanes.map(({ what, parts }) => (
            <div key={what} className="relative h-6 overflow-hidden rounded bg-stone-100">
              {parts.map((p, i) => (
                <span key={p.from} title={`${what} ${tr(p.sign)}`} className={cn("absolute inset-y-0 overflow-hidden border-l border-white text-[11px] leading-6 text-stone-800", i % 2 ? "bg-stone-200" : "bg-stone-300/70")} style={{ left: pct(p.from), width: pct(p.to - p.from) }}>
                  {(p.to - p.from) / total > 0.16 && <span className="block truncate px-1.5">{what} {tr(p.sign)}</span>}
                </span>
              ))}
              {parts.every((p) => (p.to - p.from) / total <= 0.16) && <span className="absolute left-1 top-1 rounded bg-white/90 px-1 text-[11px] leading-4 text-stone-800">{what}</span>}
            </div>
          ))}
        </div>
        {at !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-stone-900" style={{ left: pct(at) }} />}
      </div>
      <div className="mt-1.5 flex justify-between text-xs tabular-nums text-stone-600" aria-hidden>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} className={f === 0.25 || f === 0.75 ? "hidden sm:inline" : undefined}>{wall(total * f)}</span>)}
      </div>
      <p className="mt-3 text-[13px] text-stone-600">{tr("The line shows how many percentage points more often the rules are fulfilled on your event dates than on ordinary dates. Zero is usual. It is not a probability.")}</p>
    </div>
  )
}
