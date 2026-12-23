"use client"

import { type KeyboardEvent, useEffect, useId, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowUpRight, LoaderCircle, Search } from "lucide-react"
import { INPUT, LINK } from "@/components/research/library/styles"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type * as Finder from "./find"

/** Where a word can be looked up when no page has it in its name. */
const INSIDE = [
  { href: "/blogs?q=", label: "Search the blogs for “{query}”" },
  { href: "/research/research-papers?q=", label: "Search research papers for “{query}”" },
  { href: "/education/library?q=", label: "Search the library for “{query}”" },
]

/** Finds the site's pages while typing, and offers the page the wrong address most resembles. */
export function FindPage() {
  const tr = useTr()
  const router = useRouter()
  const path = usePathname() || ""
  const id = useId()
  const [finder, setFinder] = useState<typeof Finder | "failed" | null>(null)
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [going, start] = useTransition()

  // The list of pages is not needed for the first paint.
  useEffect(() => {
    let gone = false
    import("./find").then((m) => !gone && setFinder(m), () => !gone && setFinder("failed"))
    return () => void (gone = true)
  }, [])
  const ready = finder && finder !== "failed" ? finder : null
  const meant = useMemo(() => ready?.guess(path, tr) ?? null, [ready, path, tr])

  const typed = query.trim()
  const shown = open && typed.length > 0
  const pages = useMemo(() => (ready && typed ? ready.find(typed, tr) : []), [ready, typed, tr])
  const rows = [...pages.map((p) => ({ href: p.href, label: tr(p.label), desc: tr(p.desc) })), ...INSIDE.map((p) => ({ href: p.href + encodeURIComponent(typed), label: tr(p.label, { query: typed }), desc: "" }))]
  const current = Math.min(active, rows.length - 1)
  const go = (href: string) => {
    setOpen(false)
    start(() => router.push(href))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Escape" && shown) setOpen(false)
    else if (e.key === "Enter" && typed) go(rows[shown ? current : 0].href)
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && typed) {
      if (shown) setActive((current + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length)
      else setOpen(true)
    } else return
    e.preventDefault()
  }

  return (
    <div role="search" className="relative z-10 mt-8 text-left" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label htmlFor={`${id}-q`} className="mb-2 block text-sm font-semibold text-stone-900">{tr("What were you looking for?")}</label>
      <div className="relative">
        {going || (shown && !finder) ? <LoaderCircle aria-hidden className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-amber-700 motion-safe:animate-spin" /> : <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-500" />}
        <input
          id={`${id}-q`} type="text" inputMode="search" enterKeyHint="search" role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={shown ? `${id}-${current}` : undefined}
          autoComplete="off" spellCheck={false} maxLength={60} value={query} placeholder={tr("Panchang, dasha, a book…")} aria-busy={going}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={cn(INPUT, "min-h-13 rounded-2xl pl-12 shadow-sm sm:text-base")}
        />
        <p role="status" className="sr-only">{going ? tr("Loading…") : shown && finder ? (pages.length === 1 ? tr("1 result") : tr("{count} results", { count: pages.length })) : ""}</p>
        <div id={`${id}-list`} role="listbox" aria-label={tr("Search results")} hidden={!shown} className="absolute inset-x-0 top-full mt-2 max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain rounded-2xl border border-stone-200 bg-white p-1.5 shadow-[0_24px_60px_-24px_rgba(30,27,75,0.35)]">
          {shown && rows.map((row, i) => (
            <Link
              key={row.href} id={`${id}-${i}`} role="option" aria-selected={i === current} tabIndex={-1} href={row.href} prefetch={false}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => i !== current && setActive(i)}
              onClick={(e) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); go(row.href) } }}
              className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 py-2", i === current && "bg-amber-50", i === pages.length && i > 0 && "mt-1")}
            >
              <span className="min-w-0 flex-1">
                <span className={cn("block break-words text-sm text-stone-900", row.desc && "font-semibold")}>{row.label}</span>
                {row.desc && <span className="block truncate text-xs text-stone-600">{row.desc}</span>}
              </span>
              {row.desc ? <ArrowUpRight aria-hidden className="size-4 shrink-0 text-stone-400" /> : <Search aria-hidden className="size-4 shrink-0 text-stone-400" />}
            </Link>
          ))}
        </div>
      </div>
      {/* Its line is there from the start, so nothing moves when the suggestion arrives. */}
      <p className="mt-2 min-h-11 content-center text-sm text-stone-700" aria-live="polite">
        {meant && <>{tr("Did you mean")} <Link href={meant.href} className={cn(LINK, "inline-flex min-h-11 items-center")}>{tr(meant.label)}</Link>?</>}
      </p>
    </div>
  )
}
