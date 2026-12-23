"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { m as motion } from "framer-motion"
import { ArrowRight, Bookmark, BookmarkCheck, BookOpen, Clock3, Search, SlidersHorizontal, X } from "lucide-react"
import { CATEGORIES, LEVELS, STATUSES, letterOf, type CategoryId, type Entry, type EntryStatus, type Level } from "@/lib/library"
import { searchLibrary } from "@/lib/library/search"
import { useLibraryStore } from "@/lib/library/store"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useLibrary } from "./library-context"
import { useEntryTexts } from "./library-ctx"
import { LevelBadge, StatusBadge, levelLabel, statusLabel } from "./badges"
import { CATEGORY_ICON } from "./category-icons"
import { entryHref, Term } from "./term"

type View = "all" | "bookmarks" | "recent"
const PAGE = 48
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")
const isCategory = (v: string | null): v is CategoryId => CATEGORIES.some((c) => c.id === v)
const isLevel = (v: string | null): v is Level => (LEVELS as readonly string[]).includes(v ?? "")
const isStatus = (v: string | null): v is EntryStatus => (STATUSES as readonly string[]).includes(v ?? "")

function Card({ entry, via, index, short }: { entry: Entry; via?: string; index: number; short: string }) {
  const tr = useTr()
  const bookmarked = useLibraryStore((s) => s.bookmarks.includes(entry.slug))
  const toggle = useLibraryStore((s) => s.toggleBookmark)
  const cat = CATEGORIES.find((c) => c.id === entry.category)!
  const Icon = CATEGORY_ICON[entry.category]
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index, 11) * 0.025, ease: [0.2, 0.8, 0.2, 1] }}
      className="group relative flex flex-col rounded-2xl border border-stone-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(41,37,36,0.04)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_10px_28px_-12px_rgba(180,83,9,0.25)]"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-base font-semibold text-stone-900">
          <Link href={entryHref(entry.slug)} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-amber-400/70">
            {entry.term}
          </Link>
          {entry.devanagari && <span lang="sa" className="ml-2 text-sm font-normal text-stone-400">{entry.devanagari}</span>}
        </h3>
        <button
          type="button"
          onClick={() => toggle(entry.slug)}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? tr("Remove {term} from bookmarks", { term: entry.term }) : tr("Bookmark {term}", { term: entry.term })}
          className={cn("relative z-10 -mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-amber-50 active:scale-90", bookmarked ? "text-amber-600" : "text-stone-300 hover:text-stone-500")}
        >
          {bookmarked ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
        </button>
      </div>
      {via && <p className="mt-0.5 text-xs text-stone-500">{tr("Also called {name}", { name: via })}</p>}
      <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-stone-600">{short}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
          <Icon className="size-3" aria-hidden />
          {tr(cat.label)}
        </span>
        <LevelBadge level={entry.level} />
        {entry.status === "uncertain" && <StatusBadge status="uncertain" compact />}
        <ArrowRight className="ml-auto size-4 -translate-x-1 text-amber-600 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" aria-hidden />
      </div>
    </motion.li>
  )
}

export function LibraryBrowser() {
  const tr = useTr()
  const lib = useLibrary()
  const texts = useEntryTexts()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const input = useRef<HTMLInputElement>(null)

  const [query, setQuery] = useState(params.get("q") ?? "")
  const deferred = useDeferredValue(query)
  const category = isCategory(params.get("cat")) ? (params.get("cat") as CategoryId) : null
  const level = isLevel(params.get("level")) ? (params.get("level") as Level) : null
  const status = isStatus(params.get("status")) ? (params.get("status") as EntryStatus) : null
  const letter = LETTERS.includes(params.get("letter") ?? "") ? params.get("letter") : null
  const view: View = params.get("view") === "bookmarks" ? "bookmarks" : params.get("view") === "recent" ? "recent" : "all"
  const [limit, setLimit] = useState(PAGE)

  const bookmarks = useLibraryStore((s) => s.bookmarks)
  const recent = useLibraryStore((s) => s.recent)
  const clearRecent = useLibraryStore((s) => s.clearRecent)

  // A link elsewhere (the sidebar search) can change ?q while this page is open.
  const urlQ = params.get("q") ?? ""
  const typed = useRef(false)
  useEffect(() => {
    if (!typed.current) setQuery(urlQ)
    typed.current = false
  }, [urlQ])

  const setParam = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
      setLimit(PAGE)
    },
    [params, pathname, router],
  )

  // Keep the typed query in the URL (shareable), without a history entry per key.
  useEffect(() => {
    const t = setTimeout(() => {
      if (urlQ !== query.trim()) {
        typed.current = true
        setParam({ q: query.trim() || null })
      }
    }, 300)
    return () => clearTimeout(t)
  }, [query, urlQ, setParam])

  // "/" focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === "/" && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const hits = useMemo(() => {
    const all = searchLibrary(deferred, { category, level, status, letter }, lib)
    if (view === "bookmarks") return all.filter((h) => bookmarks.includes(h.entry.slug))
    if (view === "recent") return recent.flatMap((s) => all.filter((h) => h.entry.slug === s))
    return all
  }, [deferred, category, level, status, letter, view, bookmarks, recent, lib])

  const letters = useMemo(() => new Set(lib.entries.map(letterOf)), [lib])
  const filtered = !!(query || category || level || status || letter)
  const cat = category ? CATEGORIES.find((c) => c.id === category)! : null
  const CatIcon = cat ? CATEGORY_ICON[cat.id] : BookOpen
  const [showFilters, setShowFilters] = useState(!!(level || status))

  const title = view === "bookmarks" ? tr("Bookmarks") : view === "recent" ? tr("Recently viewed") : cat ? tr(cat.label) : tr("Vedic Astrology Library")
  const summary = [
    hits.length === 1 ? tr("1 entry") : tr("{count} entries", { count: hits.length }),
    letter && tr("starting with {letter}", { letter }),
    level && levelLabel(level, tr),
    status && statusLabel(status, tr),
    deferred && tr("matching “{query}”", { query: deferred }),
  ].filter(Boolean).join(" · ")

  return (
    <div className="w-full">
      {/* ---------------- header and search */}
      <motion.header
        key={`${view}-${category}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative overflow-hidden rounded-3xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-orange-50 px-5 py-7 sm:px-8 sm:py-9"
      >
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-amber-200/30 blur-3xl" />
        <p className="relative flex items-center gap-2 text-sm font-medium text-amber-800">
          <CatIcon className="size-4" aria-hidden /> {cat ? tr("Topic") : tr("Knowledge Library")}
        </p>
        <h1 className="relative mt-2 text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">{title}</h1>
        <p className="relative mt-2 max-w-2xl text-[15px] leading-7 text-stone-600">
          {cat ? (
            tr(cat.desc)
          ) : view === "all" ? (
            <>
              {tr("{count} entries on grahas, signs, houses, nakshatras, yogas, dashas, vargas, Panchang and more, each with its sources.", { count: lib.entries.length })}{" "}
              {tr("Point at or tap any underlined term for a quick explanation, such as")} <Term slug="navamsha" /> {tr("or")} <Term slug="vimshottari-dasha">Vimshottari</Term>.
            </>
          ) : view === "bookmarks" ? (
            tr("Entries you bookmark are kept in this browser.")
          ) : (
            tr("The entries you opened last, newest first.")
          )}
        </p>
        <div className="relative mt-6 max-w-2xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-400" aria-hidden />
          <label htmlFor="library-search" className="sr-only">{tr("Search the library")}</label>
          <input
            ref={input}
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(PAGE)
            }}
            placeholder={tr("Search: navamsa, exaltation, D10, Manglik…")}
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-2xl border border-stone-300/80 bg-white/90 pl-12 pr-20 text-base text-stone-900 shadow-sm outline-none transition-shadow placeholder:text-stone-400 focus-visible:border-amber-500 focus-visible:ring-4 focus-visible:ring-amber-400/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label={tr("Clear search")} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-stone-500 hover:bg-stone-100">
              <X className="size-4" aria-hidden />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-xs text-stone-500 sm:block">/</kbd>
          )}
        </div>
      </motion.header>

      {/* ---------------- views and filters */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={tr("Show")} className="relative inline-flex max-w-full flex-wrap rounded-xl border border-stone-200 bg-white p-1">
          {([
            ["all", "All entries", BookOpen, null],
            ["bookmarks", "Bookmarks", Bookmark, bookmarks.length],
            ["recent", "Recent", Clock3, recent.length],
          ] as const).map(([v, label, Icon, n]) => (
            <button
              key={v}
              role="tab"
              type="button"
              aria-selected={view === v}
              onClick={() => setParam({ view: v === "all" ? null : v })}
              className={cn("relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors", view === v ? "text-white" : "text-stone-600 hover:text-stone-900")}
            >
              {view === v && <motion.span layoutId="library-view-tab" className="absolute inset-0 rounded-lg bg-stone-900" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <Icon className="relative size-3.5" aria-hidden />
              <span className="relative">{tr(label)}</span>
              {n ? <span className={cn("relative text-xs", view === v ? "text-stone-300" : "text-stone-400")}>{n}</span> : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          aria-expanded={showFilters}
          className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors", showFilters || level || status ? "border-amber-300 bg-amber-50 text-amber-900" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50")}
        >
          <SlidersHorizontal className="size-4" aria-hidden /> {tr("Filters")}
          {(level ? 1 : 0) + (status ? 1 : 0) > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">{(level ? 1 : 0) + (status ? 1 : 0)}</span>}
        </button>
        {view === "recent" && recent.length > 0 && (
          <button type="button" onClick={clearRecent} className="h-10 rounded-xl px-3 text-sm text-stone-500 hover:bg-stone-100">{tr("Clear history")}</button>
        )}
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setQuery("")
              setParam({ q: null, cat: null, level: null, status: null, letter: null })
            }}
            className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm text-stone-600 hover:bg-stone-100"
          >
            <X className="size-3.5" aria-hidden /> {tr("Clear filters")}
          </button>
        )}
      </div>

      <motion.div initial={false} animate={{ height: showFilters ? "auto" : 0, opacity: showFilters ? 1 : 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
        <div className="flex flex-wrap gap-2 pt-3">
          <label className="sr-only" htmlFor="library-level">{tr("Level")}</label>
          <select id="library-level" value={level ?? ""} onChange={(e) => setParam({ level: e.target.value || null })} className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-700">
            <option value="">{tr("Any level")}</option>
            {LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l, tr)}</option>)}
          </select>
          <label className="sr-only" htmlFor="library-status">{tr("Review status")}</label>
          <select id="library-status" value={status ?? ""} onChange={(e) => setParam({ status: e.target.value || null })} className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-700">
            <option value="">{tr("Any review status")}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s, tr)}</option>)}
          </select>
        </div>
      </motion.div>

      {/* ---------------- A to Z */}
      <nav aria-label={tr("Browse A to Z")} className="-mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <ul className="flex min-w-max gap-0.5 sm:min-w-0 sm:flex-wrap">
          {LETTERS.map((l) => {
            const has = letters.has(l)
            return (
              <li key={l}>
                <button
                  type="button"
                  disabled={!has}
                  onClick={() => setParam({ letter: letter === l ? null : l })}
                  aria-pressed={letter === l}
                  aria-label={tr("Terms starting with {letter}", { letter: l })}
                  className={cn("grid size-8 place-items-center rounded-lg text-sm font-medium transition-colors", letter === l ? "bg-amber-500 text-white shadow-sm" : has ? "text-stone-600 hover:bg-amber-50 hover:text-amber-900" : "text-stone-300")}
                >
                  {l}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* ---------------- results */}
      <p className="mt-4 text-sm text-stone-500" role="status" aria-live="polite">{summary}</p>

      {hits.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-stone-600">
          {view === "bookmarks" && !filtered ? (
            <p>{tr("No bookmarks yet. Open an entry and choose Bookmark to keep it here.")}</p>
          ) : view === "recent" && !filtered ? (
            <p>{tr("Entries you open will appear here.")}</p>
          ) : (
            <p>{tr("No entry matches. Try another spelling (the search ignores accents and variants such as sh/s and v/w), or clear the filters.")}</p>
          )}
        </motion.div>
      ) : (
        <>
          <ul key={`${view}-${category}-${letter}-${level}-${status}`} className="mt-3 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {hits.slice(0, limit).map((h, i) => (
              <Card key={h.entry.slug} entry={h.entry} via={h.via} index={i} short={texts?.[h.entry.slug]?.short ?? h.entry.short} />
            ))}
          </ul>
          {hits.length > limit && (
            <div className="mt-6 text-center">
              <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="h-10 rounded-xl border border-stone-300 bg-white px-5 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-50 active:scale-[0.98]">
                {tr("Show more ({count} left)", { count: hits.length - limit })}
              </button>
            </div>
          )}
        </>
      )}

      <p className="mt-10 text-xs leading-5 text-stone-500">
        {tr("Entries are written from the classical texts and standard references and have not yet been reviewed by an astrologer. Entries marked “Disputed or uncertain” say what is in doubt. Bookmarks and recent entries stay in this browser.")}
      </p>
    </div>
  )
}
