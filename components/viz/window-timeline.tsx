"use client"

import { PLANET_COLORS } from "@/lib/viz/planets"
import type { PlanetId } from "@/lib/astro/constants"
import { TipBody, useTip } from "./kit"
import { useTr } from "@/lib/i18n"

interface Win {
  start: string
  end: string
  score: number
  mahadasha: PlanetId
  antardasha: PlanetId
}

/** Supported windows at their true dates. Bar height is the window's score, from zero. */
export function WindowTimeline({ windows, years, format }: { windows: Win[]; years: number; format: (iso: string) => string }) {
  const tr = useTr()
  const tip = useTip()
  const from = Math.min(Date.now(), ...windows.map((w) => Date.parse(w.start)))
  const span = Date.now() + years * 365.25 * 86400000 - from
  const top = Math.max(...windows.map((w) => w.score))
  if (!(top > 0)) return null
  const first = new Date(from).getUTCFullYear()
  const step = Math.max(1, Math.round(years / 5))
  const ticks = Array.from({ length: Math.floor(years / step) + 1 }, (_, i) => first + 1 + i * step)
    .map((y) => ({ y, at: ((Date.UTC(y, 0, 1) - from) / span) * 100 }))
    .filter((t) => t.at >= 0 && t.at <= 96)
  return (
    <figure className="rounded-2xl border border-amber-100 bg-gradient-to-b from-white to-amber-50/30 p-4">
      <figcaption className="text-xs text-gray-600">{tr("When the windows fall. Taller means a higher score in this chart; the colour is the sub-period planet. The number is the row in the table below.")}</figcaption>
      <div className="relative mt-3 h-28 border-b border-gray-300">
        {windows.map((w, i) => (
          <button
            key={w.start + w.antardasha}
            type="button"
            aria-label={tr("Window {value}: {start} to {end}, {mahadasha} / {antardasha}, score {score}", { value: i + 1, start: format(w.start), end: format(w.end), mahadasha: w.mahadasha, antardasha: w.antardasha, score: w.score })}
            className="group absolute inset-y-0 min-w-3 focus-visible:outline-none"
            style={{ left: `${((Date.parse(w.start) - from) / span) * 100}%`, width: `${((Date.parse(w.end) - Date.parse(w.start)) / span) * 100}%` }}
            {...tip.on(
              <TipBody title={`${w.mahadasha} / ${w.antardasha}`}>
                <p>
                  {format(w.start)} – {format(w.end)}
                </p>
                <p>{tr("Score {score}", { score: w.score })}</p>
              </TipBody>,
            )}
          >
            <span
              className="absolute inset-x-0 bottom-0 mx-auto flex justify-center rounded-t transition-opacity group-hover:opacity-75 group-focus-visible:ring-2 group-focus-visible:ring-amber-500"
              style={{ height: `${(Math.max(0, w.score) / top) * 82}%`, background: PLANET_COLORS[w.antardasha] }}
            >
              <span className="-mt-5 text-xs font-semibold tabular-nums text-gray-900">{i + 1}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="relative h-5 text-xs tabular-nums text-gray-600" aria-hidden>
        {ticks.map((t) => (
          <span key={t.y} className="absolute top-1" style={{ left: `${t.at}%` }}>
            {t.y}
          </span>
        ))}
      </div>
      {tip.node}
    </figure>
  )
}
