"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import Link from "next/link"
import { ChevronRight, CloudOff, Plus, Search, Sparkles, X } from "lucide-react"
import { CONTROL } from "@/components/forms/form-kit"
import { useAuth } from "@/components/auth/auth-provider"
import { useAccountChartList } from "@/lib/account-charts"
import { formatBirthDate, formatBirthTime, signGlyph } from "@/lib/format-birth"
import { mergeKundlis, searchKundlis, type SavedKundli } from "@/lib/saved-kundlis"
import { useKundliStore, useStoreHydrated } from "@/lib/store"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

/**
 * Choose one of the saved kundlis for a person. Lists this browser's charts and, when signed in,
 * the account's. `taken` is the other person's kundli: it is shown but can't be chosen twice.
 */
export function KundliPicker({ person, selected, taken, onPick, onClose, note, next = "/match-making" }: { person: 1 | 2; selected: string | null; taken: string | null; onPick: (k: SavedKundli) => void; onClose: () => void; note?: string; next?: string }) {
  const tr = useTr()
  const dialog = useRef<HTMLDialogElement>(null)
  const rows = useRef<HTMLUListElement>(null)
  const ready = useStoreHydrated()
  const userId = useAuth().user?.id ?? null
  const saved = useKundliStore((s) => s.savedCharts)
  const { charts, status, retry } = useAccountChartList()
  const [query, setQuery] = useState("")
  const all = useMemo(() => mergeKundlis(ready ? saved : [], charts, userId), [ready, saved, charts, userId])
  const shown = useMemo(() => searchKundlis(all, query), [all, query])
  const loading = !ready || status === "loading"

  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    const { overflow } = document.documentElement.style
    document.documentElement.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = overflow
      d?.close()
    }
  }, [])

  /** Up and down move between the search box and the kundlis. */
  const onArrows = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    const buttons = [...(rows.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])]
    if (!buttons.length) return
    e.preventDefault()
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === "ArrowDown" ? Math.min(at + 1, buttons.length - 1) : at - 1
    if (next < 0) dialog.current?.querySelector("input")?.focus()
    else buttons[next].focus()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="picker-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={onArrows}
      className="m-auto max-h-[min(40rem,calc(100dvh-2rem))] w-[min(32rem,calc(100vw-1.5rem))] overflow-hidden rounded-[28px] border border-white/80 bg-transparent p-0 font-inter text-stone-900 shadow-[0_40px_100px_-30px_rgba(90,50,10,0.55)] outline-none backdrop:bg-stone-900/25 backdrop:backdrop-blur-sm motion-safe:animate-[rise_0.25s_cubic-bezier(0.22,1,0.36,1)]"
    >
      <div className="flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col bg-gradient-to-br from-white/85 via-amber-50/80 to-orange-50/80 backdrop-blur-2xl backdrop-saturate-150">
        <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-6">
          <div>
            <h2 id="picker-title" className="font-playfair text-2xl leading-tight">
              {tr("Import Kundli")}
            </h2>
            <p className="mt-1 text-sm text-stone-700">{note ?? tr("Choose a saved kundli for Person {person}.", { person })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Close")} className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-stone-600 outline-none transition-colors hover:bg-white/80 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        {(all.length > 0 || loading) && (
          <div className="relative mx-5 mb-3 sm:mx-6">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-stone-500" />
            <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Search by name, place or date")} aria-label={tr("Search saved kundlis")} className={cn(CONTROL, "bg-white/80 pl-10 [&::-webkit-search-cancel-button]:hidden")} />
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {loading ? tr("Loading saved kundlis") : tr(`${shown.length} ${shown.length === 1 ? "kundli" : "kundlis"}`)}
        </p>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 [scrollbar-color:rgba(120,80,20,0.35)_transparent] [scrollbar-width:thin] sm:px-6">
          {shown.length > 0 && (
            <ul ref={rows} className="space-y-2 py-0.5">
              {shown.map((k) => (
                <Row key={k.key} kundli={k} selected={k.key === selected} taken={k.key === taken} other={person === 1 ? 2 : 1} onPick={onPick} />
              ))}
            </ul>
          )}
          {loading && (
            <div aria-hidden className={cn("space-y-2", shown.length > 0 && "mt-2")}>
              {[0, 1, 2].slice(shown.length ? 2 : 0).map((i) => (
                <div key={i} className="h-[74px] rounded-2xl border border-white/70 bg-white/50 motion-safe:animate-pulse" />
              ))}
            </div>
          )}
          {!loading && all.length === 0 && status !== "failed" && (
            <div className="rounded-2xl border border-white/80 bg-white/55 px-5 py-9 text-center">
              <Sparkles aria-hidden className="mx-auto h-7 w-7 text-amber-700" />
              <p className="mt-3 font-playfair text-xl">{tr("No saved kundlis yet")}</p>
              <p className="mx-auto mt-1 max-w-xs text-pretty text-sm text-stone-700">{tr("Create one and it will be kept here, or close this and type the birth details.")}</p>
              <Link href="/" className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-yellow-500 px-5 text-sm font-semibold text-stone-900 outline-none transition-colors hover:bg-yellow-400 focus-visible:ring-4 focus-visible:ring-amber-500/50">
                <Plus aria-hidden className="h-4 w-4" />
                {tr("Create a kundli")}
              </Link>
            </div>
          )}
          {!loading && all.length > 0 && shown.length === 0 && <p className="rounded-2xl border border-white/80 bg-white/55 px-5 py-8 text-center text-sm text-stone-700">{tr("No saved kundli matches “{value}”.", { value: query.trim() })}</p>}
          {status === "failed" && (
            <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-stone-800">
              <CloudOff aria-hidden className="h-4 w-4 shrink-0 text-amber-800" />
              {tr("Your account's kundlis couldn't be loaded.")}
              <button type="button" onClick={retry} className="rounded font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                {tr("Try again")}
              </button>
            </p>
          )}
        </div>

        {(all.length > 0 || status === "guest") && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/80 bg-white/45 px-5 py-3 text-sm sm:px-6">
            {all.length > 0 && (
              <Link href="/" className="inline-flex min-h-9 items-center gap-1.5 rounded font-medium text-stone-800 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-amber-500">
                <Plus aria-hidden className="h-4 w-4" />
                {tr("Create a kundli")}
              </Link>
            )}
            {status === "guest" && (
              <p className="text-stone-700">
                <Link href={`/login?next=${next}`} className="rounded font-medium text-stone-900 underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                  {tr("Sign in")}
                </Link>{" "}
                {tr("to see your account's kundlis.")}
              </p>
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}

function Row({ kundli, selected, taken, other, onPick }: { kundli: SavedKundli; selected: boolean; taken: boolean; other: 1 | 2; onPick: (k: SavedKundli) => void }) {
  const tr = useTr()
  const { input, facts, isSelf } = kundli
  return (
    <li>
      <button
        type="button"
        disabled={taken}
        aria-current={selected || undefined}
        onClick={() => onPick(kundli)}
        className={cn(
          "group flex w-full items-center gap-3.5 rounded-2xl border px-3 py-3 text-left outline-none transition-[background-color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-60",
          selected ? "border-amber-300 bg-amber-100/70" : "border-white/80 bg-white/55 enabled:hover:bg-white/90 enabled:hover:shadow-[0_10px_24px_-14px_rgba(120,80,10,0.5)]",
        )}
      >
        <SignBadge sign={facts?.moonSign} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{input.name}</span>
            {(isSelf || taken || selected) && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{taken ? tr("Person {other}", { other }) : selected ? tr("Chosen") : tr("You")}</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] tabular-nums text-stone-700">
            <span>{formatBirthDate(input.date)}</span>
            <span>{formatBirthTime(input.time)}</span>
            <span className="max-w-full truncate">{input.place.name}</span>
          </span>
        </span>
        {!taken && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-stone-500 transition-transform motion-safe:group-hover:translate-x-0.5" />}
      </button>
    </li>
  )
}

export const SignBadge = ({ sign }: { sign?: string }) => {
  const tr = useTr()
  return (
  <span title={sign ? tr("Moon in {sign}", { sign }) : undefined} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/80 bg-gradient-to-br from-white/90 to-amber-100/70 text-xl leading-none text-amber-800 shadow-[inset_0_1px_0_#fff,0_4px_10px_-4px_rgba(150,90,20,0.4)]">
    <span aria-hidden>{signGlyph(sign)}</span>
  </span>
)
}
