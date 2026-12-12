"use client"

import { useEffect, useId, useRef, useState } from "react"
import { MapPin } from "lucide-react"
import { Input } from "@/components/ui/input"
import { astroAPI, type PlaceResult } from "@/lib/api"
import type { BirthPlace } from "@/lib/astro/types"

interface PlaceSearchProps {
  value: BirthPlace | null
  onChange: (place: BirthPlace | null) => void
  placeholder?: string
  id?: string
  invalid?: boolean
  noMatch?: string
}

/** Birthplace autocomplete backed by /api/places (offline GeoNames data). */
export function PlaceSearch({ value, onChange, placeholder = "Start typing a city…", id, invalid, noMatch = "No match. Try a nearby larger town, or enter coordinates under “Advanced”." }: PlaceSearchProps) {
  const [query, setQuery] = useState(value?.name ?? "")
  const [results, setResults] = useState<PlaceResult[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const listId = useId()
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setQuery(value?.name ?? "")
  }, [value?.name])

  useEffect(() => {
    if (value && query === value.name) return
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    const timer = setTimeout(async () => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setLoading(true)
      try {
        const { results } = await astroAPI.searchPlaces(q, ctrl.signal)
        setResults(results)
        setActive(0)
        setOpen(true)
      } catch {
        /* aborted or offline */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [query, value])

  const choose = (r: PlaceResult) => {
    onChange({ name: r.label, latitude: r.latitude, longitude: r.longitude, timezone: r.timezone, country: r.countryCode })
    setQuery(r.label)
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          if (value) onChange(null)
        }}
        onFocus={() => results.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !results.length) return
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, results.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === "Enter") {
            e.preventDefault()
            choose(results[active])
          } else if (e.key === "Escape") {
            setOpen(false)
          }
        }}
      />
      {loading && <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />}
      {open && results.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-white shadow-lg">
          {results.map((r, i) => (
            <li
              key={r.id}
              role="option"
              aria-selected={i === active}
              className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm ${i === active ? "bg-yellow-50" : "hover:bg-gray-50"}`}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(r)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
              <span>
                <span className="font-medium text-gray-900">{r.name}</span>
                <span className="text-gray-500">{[r.region, r.country].filter(Boolean).map((s) => `, ${s}`).join("")}</span>
                <span className="block text-xs text-gray-400">
                  {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}° · {r.timezone}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && !loading && query.trim().length >= 2 && results.length === 0 && (
        <div className="absolute z-20 mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-500 shadow">
          {noMatch}
        </div>
      )}
    </div>
  )
}
