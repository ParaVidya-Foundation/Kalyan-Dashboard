"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Check, MapPin, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { astroAPI, type PlaceResult } from "@/lib/api"
import type { BirthPlace } from "@/lib/astro/types"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

interface PlaceSearchProps {
  value: BirthPlace | null
  onChange: (place: BirthPlace | null) => void
  placeholder?: string
  id?: string
  invalid?: boolean
  required?: boolean
  describedBy?: string
  noMatch?: string
  /** Show a map pin inside the field. */
  icon?: boolean
  inputClassName?: string
}

/** What the list shows, and the text it was searched for: never mistake old results for new ones. */
type Search = { query: string; results: PlaceResult[]; failed: boolean }

/** Birthplace autocomplete backed by /api/places (offline GeoNames data). */
export function PlaceSearch({ value, onChange, placeholder = "Start typing a city…", id, invalid, required, describedBy, noMatch = "No match. Try a nearby larger town, or enter coordinates under “Advanced”.", icon, inputClassName }: PlaceSearchProps) {
  const tr = useTr()
  const [query, setQuery] = useState(value?.name ?? "")
  const [search, setSearch] = useState<Search | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const q = query.trim()

  // Follow a place set or cleared from outside, without wiping what is being typed.
  const shown = useRef(value?.name)
  useEffect(() => {
    const before = shown.current
    shown.current = value?.name
    setQuery((typed) => value?.name ?? (typed === before ? "" : typed))
  }, [value?.name])

  useEffect(() => {
    if (value || q.length < 2) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const { results } = await astroAPI.searchPlaces(q, ctrl.signal)
        setSearch({ query: q, results, failed: false })
      } catch {
        if (ctrl.signal.aborted) return
        setSearch({ query: q, results: [], failed: true })
      }
      setActive(0)
    }, 180)
    // Also cancels a request still running, so a late answer can't replace a newer one.
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [q, value, attempt])

  const searching = !value && q.length >= 2 && search?.query !== q
  const results = !value && q.length >= 2 && search && !search.failed ? search.results : []
  const listOpen = open && results.length > 0
  const settled = open && !value && q.length >= 2 && !searching && results.length === 0

  useEffect(() => {
    if (listOpen) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" })
  }, [active, listOpen])

  const choose = (r: PlaceResult) => {
    onChange({ name: r.label, latitude: r.latitude, longitude: r.longitude, timezone: r.timezone, country: r.countryCode })
    setQuery(r.label)
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={listOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listOpen ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={tr(placeholder)}
        value={query}
        className={cn(inputClassName, icon && "pl-10", "pr-11")}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          if (value) onChange(null)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false)
          } else if (!listOpen) {
            // Enter while still searching must not send the form without a place.
            if (e.key === "Enter" && searching) e.preventDefault()
            if (e.key === "ArrowDown" && results.length) {
              e.preventDefault()
              setOpen(true)
            }
          } else if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, results.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === "Enter") {
            e.preventDefault()
            if (searching) return
            choose(results[active])
          }
        }}
      />
      {icon && <MapPin aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-stone-500" />}
      {searching ? (
        <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -mt-2 h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-amber-600" />
      ) : (
        query && (
          <button
            type="button"
            aria-label={tr("Clear place")}
            // Keep focus in the field on mouse and touch.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("")
              onChange(null)
              inputRef.current?.focus()
            }}
            className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-stone-500 outline-none hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        )
      )}

      {listOpen && (
        <ul ref={listRef} id={listId} role="listbox" aria-label={tr("Places")} className="absolute z-30 mt-2 max-h-72 w-full overflow-auto overscroll-contain rounded-xl border border-stone-200 bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(68,50,10,0.28)]">
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm", i === active && "bg-amber-100/70")}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(r)
              }}
              onMouseMove={() => i !== active && setActive(i)}
            >
              <span className="min-w-0 flex-1">
                <span className="font-medium text-stone-900">{r.name}</span>
                {r.alias && <span className="text-stone-600"> ({r.alias})</span>}
                <span className="block text-[13px] text-stone-600">
                  {[r.region, r.country].filter(Boolean).join(", ")}
                  <span className="text-stone-500">
                    {" "}
                    · {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}°
                  </span>
                </span>
              </span>
              {i === active && <Check aria-hidden className="h-4 w-4 shrink-0 text-amber-700" />}
            </li>
          ))}
        </ul>
      )}
      {settled && (
        <div role="status" className="absolute z-30 mt-2 w-full rounded-xl border border-stone-200 bg-white px-3.5 py-3 text-sm text-stone-700 shadow-[0_16px_40px_-12px_rgba(68,50,10,0.28)]">
          {search?.failed ? (
            <>
              {tr("Couldn't search just now.")}{" "}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearch(null)
                  setAttempt((n) => n + 1)
                }}
                className="font-medium text-stone-900 underline underline-offset-2"
              >
                {tr("Try again")}
              </button>
            </>
          ) : (
            tr(noMatch)
          )}
        </div>
      )}
    </div>
  )
}
