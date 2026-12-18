"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, m as motion } from "framer-motion"
import { BookOpen, Bookmark, Clock3, Library as LibraryIcon, PanelLeft, Search, X, type LucideIcon } from "lucide-react"
import { CATEGORY_ICON } from "./category-icons"
import { CATEGORIES, type CategoryId } from "@/lib/library"
import { searchLibrary } from "@/lib/library/search"
import { useLibraryStore } from "@/lib/library/store"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useLibrary } from "./library-context"
import { entryHref } from "./term"


const BASE = "/education/library"

/** Quick search: type, pick a result with the arrows, Enter opens it. */
function JumpSearch({ onDone }: { onDone?: () => void }) {
  const tr = useTr()
  const lib = useLibrary()
  const router = useRouter()
  const [q, setQ] = useState("")
  const [active, setActive] = useState(0)
  const hits = useMemo(() => (q.trim() ? searchLibrary(q, {}, lib).slice(0, 6) : []), [q, lib])
  const go = (href: string) => {
    router.push(href)
    setQ("")
    onDone?.()
  }
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, hits.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === "Enter" && q.trim()) go(hits[active] ? entryHref(hits[active].entry.slug) : `${BASE}?q=${encodeURIComponent(q.trim())}`)
          else if (e.key === "Escape") setQ("")
        }}
        placeholder={tr("Jump to a term…")}
        aria-label={tr("Jump to a term")}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 outline-none transition-shadow placeholder:text-stone-400 focus-visible:border-amber-400 focus-visible:ring-4 focus-visible:ring-amber-400/15 [&::-webkit-search-cancel-button]:hidden"
      />
      <AnimatePresence>
        {hits.length > 0 && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white p-1 shadow-xl shadow-stone-900/10"
          >
            {hits.map((h, i) => (
              <li key={h.entry.slug} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(entryHref(h.entry.slug))}
                  className={cn("flex w-full items-baseline gap-2 rounded-lg px-2.5 py-2 text-left text-sm", i === active ? "bg-amber-50 text-amber-950" : "text-stone-700")}
                >
                  <span className="font-medium">{h.entry.term}</span>
                  {h.entry.devanagari && <span lang="sa" className="truncate text-xs text-stone-400">{h.entry.devanagari}</span>}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function NavItem({ href, active, icon: Icon, children, count, onNavigate }: { href: string; active: boolean; icon: LucideIcon; children: ReactNode; count?: number; onNavigate?: () => void }) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn("group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors", active ? "font-semibold text-amber-950" : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900")}
    >
      {active && <motion.span layoutId="library-nav-active" className="absolute inset-0 rounded-lg bg-amber-100/80 ring-1 ring-amber-200" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
      <Icon className={cn("relative size-4 shrink-0 transition-colors", active ? "text-amber-700" : "text-stone-400 group-hover:text-stone-600")} aria-hidden />
      <span className="relative min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined && <span className={cn("relative text-xs tabular-nums", active ? "text-amber-800" : "text-stone-400")}>{count}</span>}
    </Link>
  )
}

/** Reads the query string, unknown when pages are built. Keep it in its own Suspense, or the entry beside it is left out of the HTML. */
function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const tr = useTr()
  const lib = useLibrary()
  const pathname = usePathname()
  const params = useSearchParams()
  const bookmarks = useLibraryStore((s) => s.bookmarks.length)
  const recent = useLibraryStore((s) => s.recent)

  const onIndex = pathname === BASE
  const slug = pathname.startsWith(`${BASE}/`) ? pathname.slice(BASE.length + 1) : null
  const current: CategoryId | null = onIndex ? ((params.get("cat") as CategoryId) ?? null) : slug ? (lib.bySlug.get(slug)?.category ?? null) : null
  const view = onIndex ? (params.get("view") ?? "all") : null

  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const e of lib.entries) c.set(e.category, (c.get(e.category) ?? 0) + 1)
    return c
  }, [lib])
  const recentEntries = recent.slice(0, 5).map((s) => lib.bySlug.get(s)).filter((e) => !!e)

  return (
    <div className="flex flex-col gap-5">
      <Link href={BASE} onClick={onNavigate} className="flex items-center gap-2.5 rounded-xl px-1 py-0.5">
        <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-600/20">
          <LibraryIcon className="size-[18px]" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-stone-900">{tr("Vedic Astrology Library")}</span>
          <span className="block text-xs text-stone-500">{tr("{count} entries", { count: lib.entries.length })}</span>
        </span>
      </Link>

      <JumpSearch onDone={onNavigate} />

      <nav aria-label={tr("Browse")} className="space-y-0.5">
        <NavItem href={BASE} active={onIndex && view === "all" && !current} icon={BookOpen} count={lib.entries.length} onNavigate={onNavigate}>{tr("All entries")}</NavItem>
        <NavItem href={`${BASE}?view=bookmarks`} active={view === "bookmarks"} icon={Bookmark} count={bookmarks} onNavigate={onNavigate}>{tr("Bookmarks")}</NavItem>
        <NavItem href={`${BASE}?view=recent`} active={view === "recent"} icon={Clock3} count={recent.length} onNavigate={onNavigate}>{tr("Recently viewed")}</NavItem>
      </nav>

      <nav aria-label={tr("Topics")}>
        <h2 className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{tr("Topics")}</h2>
        <ul className="space-y-0.5">
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              <NavItem href={`${BASE}?cat=${c.id}`} active={current === c.id && view !== "bookmarks" && view !== "recent"} icon={CATEGORY_ICON[c.id]} count={counts.get(c.id) ?? 0} onNavigate={onNavigate}>
                {tr(c.label)}
              </NavItem>
            </li>
          ))}
        </ul>
      </nav>

      {recentEntries.length > 0 && (
        <div>
          <h2 className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{tr("Recently viewed")}</h2>
          <ul className="space-y-0.5">
            {recentEntries.map((e) => (
              <li key={e.slug}>
                <Link href={entryHref(e.slug)} onClick={onNavigate} className={cn("block truncate rounded-lg px-2.5 py-1 text-sm", slug === e.slug ? "text-amber-900" : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900")}>
                  {e.term}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** The library's frame: a sticky sidebar from 1024px, a slide-in drawer below that. */
export function LibraryShell({ children }: { children: ReactNode }) {
  const tr = useTr()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Close the drawer on navigation and on Escape; keep the page from scrolling behind it.
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("keydown", key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", key)
      document.body.style.overflow = overflow
    }
  }, [open])

  // The editor needs the full width.
  if (pathname.startsWith(`${BASE}/admin`)) return <>{children}</>

  return (
    <div className="mx-auto flex w-full max-w-[90rem] gap-8 lg:px-2">
      <aside aria-label={tr("Library navigation")} className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain pb-8 pr-1 [scrollbar-width:thin]">
          <Suspense><SidebarContent /></Suspense>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="sticky top-14 z-20 -mx-4 mb-4 flex items-center gap-2 border-b border-stone-200/70 bg-stone-50/85 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 shadow-sm active:scale-[0.98]"
          >
            <PanelLeft className="size-4" aria-hidden /> {tr("Topics")}
          </button>
          <Link href={BASE} className="truncate text-sm font-medium text-stone-600">{tr("Vedic Astrology Library")}</Link>
        </div>
        {children}
      </div>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={tr("Library navigation")}>
            <motion.div className="absolute inset-0 bg-stone-950/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              className="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col bg-stone-50 shadow-2xl"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <div className="flex items-center justify-end px-3 pt-3">
                <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={tr("Close")} className="grid size-9 place-items-center rounded-lg text-stone-500 hover:bg-stone-200/60">
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-8">
                <SidebarContent onNavigate={() => setOpen(false)} />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
