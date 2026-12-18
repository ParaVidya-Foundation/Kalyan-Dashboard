"use client"

import { type KeyboardEvent, type ReactNode, type Ref, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Clock3, CornerDownLeft, Search, TrendingUp, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { completion, groupHits, normalize, searchModules } from "@/lib/nav/search"
import { STARTER_MODULES, moduleByHref, type NavModule } from "@/lib/nav/modules"
import type { IconComponent } from "@/components/icons/astro-icons"
import { frequentModules, useNavStore } from "@/lib/nav/nav-store"
import { useTr } from "@/lib/i18n"

export type SidebarSearchHandle = { focus: () => void }

type Row = { key: string; item: NavModule }
type Group = { id: string; title: string; icon: IconComponent; rows: Row[] }

/** Bolds the part of the label that was typed. */
function Highlight({ text, query }: { text: string; query: string }) {
  const tr = useTr()
  const label = tr(text)
  const word = normalize(query)
    .split(" ")
    .find((w) => w.length > 1 && label.toLowerCase().includes(w))
  if (!word) return <>{label}</>
  const at = label.toLowerCase().indexOf(word)
  return (
    <>
      {label.slice(0, at)}
      <mark className="bg-transparent font-semibold text-indigo-700">{label.slice(at, at + word.length)}</mark>
      {label.slice(at + word.length)}
    </>
  )
}

export function ModuleIcon({ item, active = false }: { item: NavModule; active?: boolean }) {
  const Icon = item.icon
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-7 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-semibold tabular-nums transition-colors duration-200",
        active ? "bg-white/15 text-amber-300" : "bg-indigo-950/[0.05] text-indigo-900/70 group-hover:bg-amber-100 group-hover:text-amber-800",
      )}
    >
      {item.code ?? <Icon className="h-4 w-4" strokeWidth={1.75} />}
    </span>
  )
}

/**
 * Search field plus the area below it. While searching, results cover the navigation passed as
 * `children`; the navigation stays mounted so its scroll position and open sections are kept.
 */
export function SidebarSearch({
  ref,
  action,
  children,
  onNavigate,
  onDismiss,
}: {
  ref?: Ref<SidebarSearchHandle>
  /** Control shown beside the field (collapse or close). */
  action?: ReactNode
  children: ReactNode
  onNavigate: () => void
  /** Search was left without picking anything. */
  onDismiss: () => void
}) {
  const tr = useTr()
  const router = useRouter()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const visits = useNavStore((s) => s.visits)
  const recent = useNavStore((s) => s.recent)
  const addRecent = useNavStore((s) => s.addRecent)
  const clearRecent = useNavStore((s) => s.clearRecent)

  useImperativeHandle(ref, () => ({
    focus: () => {
      setOpen(true)
      input.current?.focus()
      input.current?.select()
    },
  }))

  const searching = query.trim().length > 0

  const groups = useMemo<Group[]>(() => {
    if (!open) return []
    if (searching) {
      return groupHits(searchModules(query, visits, 12, tr)).map((g) => ({
        id: g.section.id,
        title: g.section.title,
        icon: g.section.icon,
        rows: g.hits.map((h) => ({ key: h.item.href, item: h.item })),
      }))
    }
    const rows = (prefix: string, hrefs: string[]) =>
      hrefs.flatMap((href) => {
        const item = moduleByHref(href)
        return item ? [{ key: prefix + href, item }] : []
      })
    const frequent = frequentModules(visits)
    return [
      { id: "recent", title: "Recent searches", icon: Clock3, rows: rows("r", recent) },
      frequent.length
        ? { id: "frequent", title: "Frequently used", icon: TrendingUp, rows: rows("f", frequent) }
        : { id: "popular", title: "Good places to start", icon: TrendingUp, rows: rows("p", STARTER_MODULES) },
    ].filter((g) => g.rows.length)
  }, [open, searching, query, visits, recent, tr])

  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const current = Math.min(active, flat.length - 1)
  const rest = searching && open ? completion(query, flat[0]?.item, tr) : ""
  const optionId = (i: number) => `${id}-option-${i}`

  const close = () => {
    setOpen(false)
    setQuery("")
    setActive(0)
  }

  // A press anywhere outside leaves the search.
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (root.current?.contains(e.target as Node)) return
      setOpen(false)
      setQuery("")
      setActive(0)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [open])

  const picked = (item: NavModule) => {
    if (searching) addRecent(item.href)
    close()
    input.current?.blur()
    onNavigate()
  }

  const type = (value: string) => {
    setQuery(value)
    setActive(0)
    setOpen(true)
    list.current?.scrollTo({ top: 0 })
  }

  const move = (to: number) => {
    if (!flat.length) return
    const next = (to + flat.length) % flat.length
    setActive(next)
    // Scroll the list only, never the page.
    const row = document.getElementById(optionId(next))
    const box = list.current
    if (!row || !box) return
    const r = row.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (next === 0) box.scrollTop = 0
    else if (r.top < b.top + 8) box.scrollTop -= b.top + 8 - r.top
    else if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - b.bottom + 8
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    const atEnd = e.currentTarget.selectionStart === query.length && e.currentTarget.selectionEnd === query.length
    if (e.key === "ArrowDown") {
      e.preventDefault()
      if (open) move(current + 1)
      else setOpen(true)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      move(current - 1)
    } else if (e.key === "Enter") {
      e.preventDefault()
      const row = flat[current]
      if (open && row) {
        router.push(row.item.href)
        picked(row.item)
      }
    } else if (rest && atEnd && (e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey))) {
      e.preventDefault()
      type(query + rest)
    } else if (e.key === "Escape") {
      e.preventDefault()
      e.stopPropagation()
      if (searching) type("")
      else {
        close()
        input.current?.blur()
        onDismiss()
      }
    }
  }

  const starts = groups.map((_, g) => groups.slice(0, g).reduce((n, x) => n + x.rows.length, 0))

  return (
    <div
      ref={root}
      className="flex min-h-0 flex-1 flex-col"
      onBlur={(e) => {
        // Tabbed to something else on the page.
        if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget)) {
          close()
          onDismiss()
        }
      }}
    >
      <div className="flex items-center gap-1.5 p-3">
        <div className="relative flex h-11 min-w-0 flex-1 items-center rounded-2xl border border-indigo-950/10 bg-white/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(30,27,75,0.05)] transition focus-within:border-amber-400/70 focus-within:bg-white focus-within:ring-4 focus-within:ring-amber-300/25">
          <Search aria-hidden className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-indigo-900/45" />
          <div className="relative h-full min-w-0 flex-1">
            {rest && (
              <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre pl-2.5 text-base text-indigo-950/40 md:text-sm">
                <span className="invisible">{query}</span>
                {tr(rest)}
              </div>
            )}
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-label={tr("Search astrology tools")}
              aria-expanded={open}
              aria-controls={`${id}-list`}
              aria-autocomplete="both"
              aria-activedescendant={open && current >= 0 ? optionId(current) : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={60}
              value={query}
              placeholder={tr("Search tools")}
              onChange={(e) => type(e.target.value)}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onKeyDown={onKeyDown}
              className="relative h-full w-full bg-transparent pl-2.5 text-base text-indigo-950 outline-none placeholder:text-indigo-950/55 md:text-sm"
            />
          </div>
          {query ? (
            <button
              type="button"
              aria-label={tr("Clear search")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                type("")
                input.current?.focus()
              }}
              className="mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-indigo-900/60 transition hover:bg-indigo-950/5 hover:text-indigo-950"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <kbd aria-hidden className="mr-2.5 hidden shrink-0 rounded-md border border-indigo-950/10 bg-white/80 px-1.5 py-0.5 font-sans text-[11px] font-medium text-indigo-950/60 lg:block">
              {tr("Ctrl K")}
            </kbd>
          )}
        </div>
        {action}
      </div>

      <div className="relative min-h-0 flex-1">
        <div className={cn("h-full transition-opacity duration-150", open && "invisible opacity-0")}>{children}</div>

        {open && (
          <div ref={list} className="nav-scroll absolute inset-0 nav-in overflow-y-auto overscroll-contain px-3 pb-6">
            <p className="sr-only" role="status">
              {searching ? (flat.length === 1 ? tr("1 result") : tr("{count} results", { count: flat.length })) : ""}
            </p>
            <div id={`${id}-list`} role="listbox" aria-label={searching ? tr("Search results") : tr("Suggestions")}>
              {groups.map((g, gi) => {
                const GroupIcon = g.icon
                return (
                  <div key={g.id} role="group" aria-labelledby={`${id}-${g.id}`} className="pb-3">
                    <div className="flex min-h-7 items-center gap-2 px-2 pb-1 text-xs font-medium text-indigo-950/65">
                      <GroupIcon aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span id={`${id}-${g.id}`}>{tr(g.title)}</span>
                      {g.id === "recent" && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            clearRecent()
                            input.current?.focus()
                          }}
                          className="ml-auto rounded-md px-2 py-1 text-xs text-indigo-700 hover:bg-indigo-950/5"
                        >
                          {tr("Clear")}
                        </button>
                      )}
                    </div>
                    {g.rows.map((row, ri) => {
                      const i = starts[gi] + ri
                      const on = i === current
                      return (
                        <Link
                          key={row.key}
                          id={optionId(i)}
                          href={row.item.href}
                          prefetch={false}
                          role="option"
                          aria-selected={on}
                          tabIndex={-1}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseMove={() => !on && setActive(i)}
                          onClick={(e) => {
                            // A new-tab click leaves the search as it is.
                            if (!(e.metaKey || e.ctrlKey || e.shiftKey)) picked(row.item)
                          }}
                          className={cn(
                            "group flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors duration-100",
                            on && "bg-white shadow-[0_1px_2px_rgba(30,27,75,0.06),0_6px_18px_-8px_rgba(30,27,75,0.22)] ring-1 ring-amber-300/60",
                          )}
                        >
                          <ModuleIcon item={row.item} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-indigo-950">
                              <Highlight text={row.item.label} query={query} />
                            </span>
                            <span className="block truncate text-xs text-indigo-950/65">{tr(row.item.desc)}</span>
                          </span>
                          {on && <CornerDownLeft aria-hidden className="h-3.5 w-3.5 shrink-0 text-indigo-950/40" />}
                        </Link>
                      )
                    })}
                  </div>
                )
              })}
            </div>
            {searching && !flat.length && (
              <div className="px-3 py-8 text-center">
                <p className="break-words text-sm font-medium text-indigo-950">{tr("No tool matches “{value}”", { value: query.trim() })}</p>
                <p className="mt-1 text-sm text-indigo-950/65">{tr("Try a chart code like D9, or a topic like career or Manglik.")}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
