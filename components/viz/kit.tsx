"use client"

import { useCallback, useEffect, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, CircleDot, TrendingDown, TrendingUp } from "lucide-react"
import { PLANET_ABBR, type PlanetId } from "@/lib/astro/constants"
import { PLANET_COLORS, tint } from "@/lib/viz/planets"
import type { Tone } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

// ---------------------------------------------------------------- Surfaces

export function Panel({ title, note, actions, children, className }: { title?: ReactNode; note?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  const tr = useTr()
  return (
    <section
      className={cn(
        "@container rounded-3xl border border-amber-100/80 bg-gradient-to-b from-white to-amber-50/25 p-4 shadow-[0_10px_40px_-18px_rgba(146,94,10,0.22)] motion-safe:animate-[rise_.5s_cubic-bezier(.16,1,.3,1)_both] sm:p-6",
        className,
      )}
    >
      {(title || actions) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 max-w-2xl">
            {title && <h2 className="text-lg font-semibold tracking-tight text-gray-900">{tr(title)}</h2>}
            {note && <p className="mt-1 text-sm leading-relaxed text-gray-600">{tr(note)}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

/** Full numbers and method notes, one click away from the graph that summarises them. */
export function Disclosure({ title, note, children, open }: { title: string; note?: string; children: ReactNode; open?: boolean }) {
  const tr = useTr()
  return (
    <details open={open} className="group rounded-2xl border border-gray-200/80 bg-white transition-shadow open:shadow-[0_8px_30px_-16px_rgba(0,0,0,0.18)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-gray-900 transition-colors hover:bg-amber-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:px-5 [&::-webkit-details-marker]:hidden">
        {tr(title)}
        <ChevronDown className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-300 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 px-4 pb-5 pt-1 sm:px-5">
        {note && <p className="max-w-3xl text-sm leading-relaxed text-gray-600">{tr(note)}</p>}
        {children}
      </div>
    </details>
  )
}

export function StatTile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  const tr = useTr()
  return (
    <div className="rounded-2xl border border-amber-100 bg-white/80 px-4 py-3.5">
      <p className="text-xs font-medium text-gray-600">{tr(label)}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-gray-900">{tr(value)}</p>
      {(sub || tone) && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
          {tr(sub)}
          {tone && <ToneTag tone={tone} />}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Controls

export function Segmented<T extends string>({ label, options, value, onChange, className }: { label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  const tr = useTr()
  return (
    <div role="group" aria-label={tr(label)} className={cn("flex max-w-full flex-wrap gap-1 rounded-2xl border border-amber-100 bg-amber-50/60 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500",
            o.value === value ? "bg-white text-gray-900 shadow-sm ring-1 ring-amber-200" : "text-gray-600 hover:text-gray-900",
          )}
        >
          {tr(o.label)}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Identity and status

export function PlanetBadge({ id, size = 28 }: { id: PlanetId; size?: number }) {
  const tr = useTr()
  const c = PLANET_COLORS[id]
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-gray-900"
      style={{ width: size, height: size, fontSize: size * 0.4, backgroundColor: tint(c, 0.14), boxShadow: `inset 0 0 0 ${size > 30 ? 2 : 1.5}px ${c}` }}
    >
      {tr(PLANET_ABBR[id])}
    </span>
  )
}

export function PlanetName({ id, size = 24, children }: { id: PlanetId; size?: number; children?: ReactNode }) {
  const tr = useTr()
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <PlanetBadge id={id} size={size} />
      <span>
        {tr(id)}
        {children}
      </span>
    </span>
  )
}

export const TONE: Record<Tone, { fill: string; soft: string; text: string; label: string; Icon: typeof TrendingUp }> = {
  good: { fill: "#0F9D6B", soft: "#DDF5EA", text: "text-emerald-800", label: "Strong", Icon: TrendingUp },
  mid: { fill: "#C98A0B", soft: "#FBF0D2", text: "text-amber-800", label: "Average", Icon: CircleDot },
  weak: { fill: "#D1495B", soft: "#FBE4E7", text: "text-rose-800", label: "Weak", Icon: TrendingDown },
}

export function ToneTag({ tone, label }: { tone: Tone; label?: string }) {
  const tr = useTr()
  const t = TONE[tone]
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", t.text)} style={{ backgroundColor: t.soft }}>
      <t.Icon className="h-3 w-3" aria-hidden />
      {tr(label ?? t.label)}
    </span>
  )
}

export function Legend({ items }: { items: { color: string; label: ReactNode; line?: boolean }[] }) {
  const tr = useTr()
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-600">
      {items.map((i, k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          {i.line ? (
            <span aria-hidden className="w-4 border-t-[1.5px] border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: i.color }} />
          )}
          {tr(i.label)}
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------- Tooltip

type Spot = { x: number; top: number; bottom: number; content: ReactNode }

/**
 * One tooltip for a whole chart. Spread `tip.on(content)` on each mark: it opens on hover and on
 * keyboard focus (which is also what a tap gives), and closes on leave, blur, scroll or Escape.
 * Whatever a tooltip says must also be readable without it.
 */
export function useTip() {
  const [spot, setSpot] = useState<Spot | null>(null)
  const hide = useCallback(() => setSpot(null), [])
  const isOpen = spot !== null

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide()
    window.addEventListener("scroll", hide, true)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("scroll", hide, true)
      window.removeEventListener("keydown", onKey)
    }
  }, [isOpen, hide])

  const on = useCallback(
    (content: ReactNode) => {
      const show = (e: PointerEvent<Element> | FocusEvent<Element>) => {
        const r = e.currentTarget.getBoundingClientRect()
        setSpot({ x: r.left + r.width / 2, top: r.top, bottom: r.bottom, content })
      }
      return { onPointerEnter: show, onPointerLeave: hide, onFocus: show, onBlur: hide }
    },
    [hide],
  )

  const node = spot
    ? createPortal(
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[90] w-max max-w-[min(260px,calc(100vw-16px))] rounded-xl border border-amber-100 bg-white/95 px-3 py-2 text-xs leading-relaxed text-gray-700 shadow-[0_12px_36px_-10px_rgba(80,50,0,0.35)] backdrop-blur-md"
          style={{
            left: Math.min(Math.max(spot.x, 138), Math.max(138, window.innerWidth - 138)),
            ...(spot.top > 130 ? { top: spot.top - 8, transform: "translate(-50%,-100%)" } : { top: spot.bottom + 8, transform: "translateX(-50%)" }),
          }}
        >
          {spot.content}
        </div>,
        document.body,
      )
    : null

  return { on, node, hide }
}

export type Tip = ReturnType<typeof useTip>

export function TipBody({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const tr = useTr()
  return (
    <>
      <p className="font-semibold text-gray-900">{tr(title)}</p>
      {children}
    </>
  )
}
