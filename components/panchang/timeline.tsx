"use client"

import { useEffect, useRef } from "react"
import type { DayPanchang, Span } from "@/lib/astro/day"
import { clock } from "@/lib/day-store"
import { TipBody, useTip } from "@/components/viz/kit"
import { cn } from "@/lib/utils"
import { dateTime, useTr } from "@/lib/i18n"

export type Mark = Span & { color: string; label?: string; note?: string }
export type Lane = { name: string; marks: Mark[] }

/** Width of the fixed column with the lane names, px. */
const LANE_NAMES = 84

/** Sunrise to sunrise on one axis: a lane per list, night shaded, and a line at the present moment. */
export function DayTimeline({ day, now, lanes }: { day: DayPanchang; now: number; lanes: Lane[] }) {
  const tr = useTr()
  const tip = useTip()
  const from = Date.parse(day.sunrise)
  const to = Date.parse(day.nextSunrise)
  const x = (ms: number) => (100 * (Math.min(Math.max(ms, from), to) - from)) / (to - from)
  const isNow = now >= from && now < to
  // Where the bars don't fit, start at the present moment instead of at sunrise.
  const box = useRef<HTMLDivElement>(null)
  const start = isNow ? x(now) / 100 : 0
  useEffect(() => {
    const el = box.current
    if (el) el.scrollLeft = start * (el.scrollWidth - LANE_NAMES) - (el.clientWidth - LANE_NAMES) / 4
    // Once per day shown: it must not move under the reader as the clock ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day])

  // Every third hour of local time that falls inside the day.
  const ticks: number[] = []
  for (let t = Math.ceil(from / 900000) * 900000; t < to; t += 900000) {
    const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: day.place.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t).split(":").map(Number)
    if (m === 0 && h % 3 === 0) ticks.push(t)
  }
  const hour = (t: number) => dateTime("en-US", { timeZone: day.place.timezone, hour: "numeric" }).format(t)

  return (
    <div ref={box} className="relative overflow-x-auto overscroll-x-contain rounded-2xl border border-amber-100 bg-white [scrollbar-width:thin]" tabIndex={0} role="group" aria-label={tr("Timeline from sunrise to the next sunrise. Scrolls sideways on small screens.")}>
      <div className="flex min-w-[880px]">
        <div className="sticky left-0 z-20 shrink-0 border-r border-amber-100 bg-white pt-8 text-xs font-medium text-gray-700" style={{ width: LANE_NAMES }}>
          {lanes.map((l) => (
            <div key={l.name} className="flex h-11 items-center px-2.5">
              {tr(l.name)}
            </div>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 pb-2 pt-8">
          <div aria-hidden className="absolute inset-y-0 right-0 bg-indigo-950/[0.05]" style={{ left: `${x(Date.parse(day.sunset))}%` }} />
          {ticks.map((t) => (
            <div key={t} aria-hidden className="absolute inset-y-0 border-l border-gray-900/[0.07]" style={{ left: `${x(t)}%` }}>
              <span className={cn("absolute top-2 whitespace-nowrap text-[11px] tabular-nums text-gray-600", x(t) < 3 ? "left-1" : x(t) > 97 ? "right-1" : "-translate-x-1/2")}>{isNow && Math.abs(x(t) - x(now)) < 5 ? "" : tr(hour(t))}</span>
            </div>
          ))}
          {lanes.map((l) => (
            <ul key={l.name} aria-label={tr(l.name)} className="relative h-11">
              {l.marks.map((m, i) => {
                const [a, b] = [x(Date.parse(m.start)), x(Date.parse(m.end))]
                if (b <= a) return null
                const text = tr("{label}, {start} to {end}", { label: m.name, start: clock(m.start, day), end: clock(m.end, day) })
                return (
                  <li key={i} className="absolute inset-y-1.5 px-px" style={{ left: `${a}%`, width: `${b - a}%` }}>
                    <div
                      tabIndex={0}
                      role="img"
                      aria-label={m.note ? `${text}. ${tr(m.note)}` : text}
                      {...tip.on(
                        <TipBody title={m.name}>
                          <p className="tabular-nums">
                            {tr("{start} to {end}", { start: clock(m.start, day), end: clock(m.end, day) })}
                          </p>
                          {m.note && <p>{tr(m.note)}</p>}
                        </TipBody>,
                      )}
                      className="flex h-full items-center overflow-hidden rounded-md text-[11px] font-medium text-gray-900 outline-none transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-amber-600"
                      style={{ backgroundColor: `color-mix(in srgb, ${m.color} 24%, white)`, boxShadow: `inset 0 -2.5px 0 ${m.color}` }}
                    >
                      {b - a > 2.6 && <span className="truncate px-1">{tr(m.label ?? m.name)}</span>}
                    </div>
                  </li>
                )
              })}
            </ul>
          ))}
          {isNow && (
            <div aria-hidden className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-rose-600" style={{ left: `${x(now)}%` }}>
              <span className={cn("absolute top-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white", x(now) > 95 ? "right-0.5" : "-left-px")}>{tr("Now")}</span>
            </div>
          )}
        </div>
      </div>
      {tip.node}
    </div>
  )
}
