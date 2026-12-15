"use client"

import { useState, type PointerEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { m as motion, useReducedMotion } from "framer-motion"
import { ArrowUpRight, Loader2 } from "lucide-react"
import { useAccountCharts, useOpenAccountChart } from "@/lib/account-charts"
import type { AccountChart } from "@/lib/account/details"
import type { BirthInput } from "@/lib/astro/types"
import { cn } from "@/lib/utils"
import { formatBirthDate, formatBirthTime, signGlyph } from "@/lib/format-birth"
import { birthKey, chartKey, useCurrentChart, useKundliStore } from "@/lib/store"
import { useTr } from "@/lib/i18n"

const EASE = [0.22, 1, 0.36, 1] as const
const PANEL = { hidden: { opacity: 0, y: 24, scale: 0.98 }, shown: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE, delayChildren: 0.12, staggerChildren: 0.06 } } }
const ROW = { hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }

/** Moves the glass's highlight with the pointer. Written straight to CSS, so nothing re-renders. */
const followPointer = (e: PointerEvent<HTMLElement>) => {
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty("--gx", `${e.clientX - box.left}px`)
  e.currentTarget.style.setProperty("--gy", `${e.clientY - box.top}px`)
}

/**
 * Every kundli saved in this browser, most recently used first, then those in the user's account.
 * Choosing one opens it. Shown on the home page only.
 */
export function PreviousKundli({ className }: { className?: string }) {
  const tr = useTr()
  const router = useRouter()
  const still = useReducedMotion()
  const { chart: current, ready } = useCurrentChart()
  const saved = useKundliStore((s) => s.savedCharts)
  const open = useKundliStore((s) => s.setCurrentKundli)
  const account = useAccountCharts()
  const openAccount = useOpenAccountChart()
  const [opening, setOpening] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  if (!ready) return null

  const here = new Set(saved.map((s) => chartKey(s.chart)))
  const elsewhere = account.filter((c) => !here.has(birthKey(c.input, c.options)))
  const openFromAccount = async (item: AccountChart) => {
    setOpening(item.id)
    setFailed(false)
    await openAccount(item).catch(() => setFailed(true))
    setOpening(null)
  }

  return (
    <motion.section
      aria-label={tr("Previous Kundli")}
      variants={PANEL}
      initial={still ? false : "hidden"}
      animate="shown"
      onPointerMove={followPointer}
      className={cn(
        "group/glass relative isolate self-start overflow-hidden rounded-[28px] border border-white/70 bg-gradient-to-br from-white/55 via-white/25 to-white/40 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_24px_rgba(255,255,255,0.35),0_24px_60px_-24px_rgba(150,90,20,0.35)] backdrop-blur-2xl backdrop-saturate-150",
        className,
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(260px_circle_at_var(--gx,50%)_var(--gy,0%),rgba(255,255,255,0.75),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover/glass:opacity-100"
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-1.5">
        <h2 className="font-playfair text-xl text-stone-900">{tr("Previous Kundli")}</h2>
        {saved.length > 0 && (
          <Link href="/KundliCloud" className="rounded-lg px-2 py-2 text-sm font-medium text-stone-700 outline-none hover:text-stone-950 hover:underline focus-visible:ring-2 focus-visible:ring-amber-500">
            {tr("Manage")}
          </Link>
        )}
      </div>
      {saved.length + elsewhere.length === 0 ? (
        <p className="rounded-2xl border border-white/60 bg-white/35 px-4 py-5 text-sm text-stone-700">{tr("Kundlis you generate are kept here, ready to reopen.")}</p>
      ) : (
        <ul className="max-h-[21rem] space-y-2 overflow-y-auto overscroll-contain rounded-2xl p-0.5 [scrollbar-color:rgba(120,80,20,0.35)_transparent] [scrollbar-width:thin]">
          {saved.map(({ id, chart }) => {
            const active = chart === current
            return (
              <Row
                key={id}
                input={chart.input}
                moonSign={chart.planets.find((p) => p.id === "Moon")?.signName}
                active={active}
                onOpen={() => {
                  if (!active) open(chart)
                  router.push("/dashboard")
                }}
              />
            )
          })}
          {elsewhere.map((item) => (
            <Row key={item.id} input={item.input} moonSign={item.summary?.moonSign} busy={opening === item.id} disabled={opening !== null} onOpen={() => void openFromAccount(item)} />
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className="px-3 pb-1 pt-2 text-sm text-red-800">
          {tr("That kundli couldn't be opened. Please try again.")}
        </p>
      )}
    </motion.section>
  )
}

function Row({ input: { name, date, time, place }, moonSign, active, busy, disabled, onOpen }: { input: BirthInput; moonSign?: string; active?: boolean; busy?: boolean; disabled?: boolean; onOpen: () => void }) {
  const tr = useTr()
  return (
    <motion.li variants={ROW}>
      <button
        onClick={onOpen}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-current={active ? "true" : undefined}
        className={cn(
          "group flex w-full items-center gap-3.5 rounded-2xl border px-3 py-3 text-left outline-none transition-[background-color,border-color,box-shadow,transform] duration-200 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60 motion-safe:active:scale-[0.985]",
          active
            ? "border-amber-300/80 bg-amber-100/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
            : "border-white/60 bg-white/35 hover:border-white hover:bg-white/65 hover:shadow-[0_10px_24px_-14px_rgba(120,80,10,0.5)]",
        )}
      >
        <span
          title={moonSign ? tr("Moon in {moonSign}", { moonSign }) : undefined}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/80 bg-gradient-to-br from-white/90 to-amber-100/70 text-xl leading-none text-amber-800 shadow-[inset_0_1px_0_#fff,0_4px_10px_-4px_rgba(150,90,20,0.4)] transition-transform duration-300 motion-safe:group-hover:rotate-[-8deg]"
        >
          <span aria-hidden>{signGlyph(moonSign)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-stone-900">{name}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] tabular-nums text-stone-700">
            <span className="shrink-0">{formatBirthDate(date)}</span>
            <span className="shrink-0">{formatBirthTime(time)}</span>
            <span className="max-w-full truncate" title={place.name}>
              {place.name.split(",")[0]}
            </span>
          </span>
        </span>
        {busy ? (
          <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin text-stone-600" />
        ) : (
          <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-stone-500 transition-[transform,color] duration-200 group-hover:text-stone-900 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        )}
      </button>
    </motion.li>
  )
}
