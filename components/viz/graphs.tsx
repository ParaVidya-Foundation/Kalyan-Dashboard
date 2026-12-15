"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import type { Tip } from "./kit"
import { useTr } from "@/lib/i18n"

export interface Bar {
  key: string | number
  label: ReactNode
  sub?: ReactNode
  /** Read by screen readers, e.g. "House 3, Leo: 31 bindus". */
  name: string
  value: number
  color: string
  tip: ReactNode
}

/** Upright bars. The axis always starts at zero, so a bar twice as tall means twice the value. */
export function BarGraph({ bars, max, line, selected, onSelect, tip, height = 200, format = String }: {
  bars: Bar[]
  max: number
  line?: { value: number; label: string }
  selected?: string | number | null
  onSelect?: (key: Bar["key"]) => void
  tip: Tip
  height?: number
  format?: (n: number) => string
}) {
  const tr = useTr()
  return (
    <div>
      {line && (
        <p className="mb-1 flex items-center gap-1.5 text-xs text-gray-600">
          <span aria-hidden className="w-5 border-t-[1.5px] border-dashed border-gray-500" />
          {tr(line.label)}
        </p>
      )}
      <div className="relative" style={{ height: height + 20 }}>
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-1 border-b border-gray-300 sm:gap-1.5" style={{ height: height + 20 }}>
          {bars.map((b) => {
            const h = Math.max(b.value > 0 ? 3 : 0, (b.value / max) * height)
            const dim = selected != null && selected !== b.key
            return (
              <button
                key={b.key}
                type="button"
                aria-label={tr(b.name)}
                aria-pressed={onSelect ? selected === b.key : undefined}
                onClick={() => onSelect?.(b.key)}
                {...tip.on(b.tip)}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-lg transition-colors hover:bg-amber-100/40 focus-visible:bg-amber-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500"
              >
                <span className={cn("mb-1 text-xs tabular-nums text-gray-700", selected === b.key && "font-bold text-gray-900")}>{format(b.value)}</span>
                <span
                  className="w-full max-w-6 rounded-t transition-[height,opacity] duration-500 ease-out motion-reduce:transition-none"
                  style={{ height: h, backgroundColor: b.color, opacity: dim ? 0.4 : 1 }}
                />
              </button>
            )
          })}
        </div>
        {line && <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-gray-500/80" style={{ bottom: (line.value / max) * height }} />}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-1.5">
        {bars.map((b) => (
          <div key={b.key} className={cn("min-w-0 flex-1 text-center text-xs leading-tight text-gray-600", selected === b.key && "font-semibold text-gray-900")}>
            {b.label}
            {b.sub && <span className="block text-[11px] text-gray-500">{b.sub}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A value against the minimum it needs, on one zero-based scale shared by all rows. */
export function Bullet({ value, target, max, color }: { value: number; target?: number; max: number; color: string }) {
  return (
    <span aria-hidden className="relative block h-3 w-full rounded-full bg-gray-100">
      <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.min(100, (value / max) * 100)}%`, backgroundColor: color }} />
      {target !== undefined && <span className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-gray-900 ring-2 ring-white" style={{ left: `${(target / max) * 100}%` }} />}
    </span>
  )
}

/** A bar that can fall either side of zero (Drik Bala may be negative). */
export function SignedBar({ value, min, max, color }: { value: number; min: number; max: number; color: string }) {
  const span = max - min
  const zero = (-min / span) * 100
  const w = (Math.abs(value) / span) * 100
  return (
    <span aria-hidden className="relative block h-3 w-full rounded bg-gray-100">
      <span
        className="absolute inset-y-0 rounded transition-all duration-500 ease-out motion-reduce:transition-none"
        style={{ left: `${value < 0 ? zero - w : zero}%`, width: `${w}%`, backgroundColor: color }}
      />
      {min < 0 && <span className="absolute -inset-y-1 w-px bg-gray-500" style={{ left: `${zero}%` }} />}
    </span>
  )
}

/** One gold hue from light to dark for size. `share` is 0 to 1. */
export function heat(share: number): { backgroundColor: string; color: string } {
  const s = Math.min(1, Math.max(0, share))
  const mix = (a: number, b: number) => Math.round(a + (b - a) * s)
  return { backgroundColor: `rgb(${mix(255, 146)},${mix(251, 78)},${mix(240, 8)})`, color: s > 0.62 ? "#fff" : "#292524" }
}
