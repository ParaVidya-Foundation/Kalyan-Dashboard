"use client"

import { useEffect, useState, type ReactNode } from "react"
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from "lucide-react"
import { ChartLoading } from "@/components/astro/chart-guard"
import { PlaceSearch } from "@/components/astro/place-search"
import { PageFrame } from "@/components/astro/views"
import { DateInput } from "@/components/forms/date-input"
import { CONTROL, FormField } from "@/components/forms/form-kit"
import { astroAPI } from "@/lib/api"
import type { DayPanchang } from "@/lib/astro/day"
import type { BirthPlace } from "@/lib/astro/types"
import { addDays, clock, dateAt, useDayStore } from "@/lib/day-store"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

const BUTTON =
  "inline-flex h-12 items-center justify-center rounded-xl border border-stone-300/90 bg-white px-3.5 text-sm font-medium text-stone-800 outline-none transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50"
const MIN = "1800-01-02"
const MAX = "2200-12-30"

/** Date and place controls, and the day's Panchang for whatever is shown below them. */
export function DayFrame({ title, intro, controls, children }: { title: string; intro: string; controls?: ReactNode; children: (day: DayPanchang, now: number) => ReactNode }) {
  // The date depends on the visitor's clock and saved place, so nothing is drawn on the server.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <PageFrame title={title} intro={intro}>
      {now === null ? <ChartLoading /> : <Loaded now={now} controls={controls} render={children} />}
    </PageFrame>
  )
}

type Result = { key: string; day?: DayPanchang; error?: string }

function Loaded({ now, controls, render }: { now: number; controls?: ReactNode; render: (day: DayPanchang, now: number) => ReactNode }) {
  const tr = useTr()
  const { place, date: chosen, setPlace, setDate } = useDayStore()
  // While a new place is being typed the old one stays in use.
  const [editing, setEditing] = useState<BirthPlace | null>(place)
  const today = dateAt(now, place.timezone)
  const date = chosen ?? today
  const [attempt, setAttempt] = useState(0)
  const key = `${date}|${place.latitude}|${place.longitude}|${place.timezone}|${attempt}`
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    let stale = false
    astroAPI.day(date, place).then(
      (day) => !stale && setResult({ key, day }),
      (e: Error) => !stale && setResult({ key, error: e.message || "The Panchang couldn't be loaded." }),
    )
    return () => {
      stale = true
    }
    // `key` stands for the date and the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const loading = result?.key !== key
  const day = result?.day
  const pick = (d: string) => d >= MIN && d <= MAX && setDate(d === today ? null : d)

  return (
    <>
      <div className="relative z-20 grid gap-4 @2xl:grid-cols-2">
        <FormField
          label="Date"
          icon={CalendarDays}
          action={
            chosen !== null && (
              <button type="button" onClick={() => setDate(null)} className="rounded text-sm font-medium text-amber-800 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-amber-500">
                {tr("Back to today")}
              </button>
            )
          }
        >
          {(props) => (
            <div className="flex gap-2">
              <DateInput {...props} min={MIN} max={MAX} value={date} onChange={(d) => d && pick(d)} className={cn(CONTROL, "pl-10")} />
              <button type="button" className={BUTTON} aria-label={tr("Previous day")} disabled={date <= MIN} onClick={() => pick(addDays(date, -1))}>
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className={BUTTON} aria-label={tr("Next day")} disabled={date >= MAX} onClick={() => pick(addDays(date, 1))}>
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
        </FormField>
        <FormField label="Place" icon={MapPin}>
          {(props) => (
            <PlaceSearch
              id={props.id}
              value={editing}
              onChange={(p) => {
                setEditing(p)
                if (p) setPlace(p)
              }}
              placeholder="City, town or village"
              noMatch="No match. Try a nearby larger town."
              inputClassName={cn(CONTROL, "pl-10")}
            />
          )}
        </FormField>
        {controls}
      </div>

      {loading && !day ? (
        <ChartLoading />
      ) : result?.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {tr(result.error)}
          <button type="button" className={cn(BUTTON, "h-10")} onClick={() => setAttempt((n) => n + 1)}>
            {tr("Try again")}
          </button>
        </div>
      ) : day ? (
        <div aria-busy={loading} className={cn("space-y-8 transition-opacity duration-200", loading && "opacity-50")}>
          {date === today && now < Date.parse(day.sunrise) && !loading && (
            <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              {tr("A Panchang day starts at sunrise ({sunrise}). Until then, yesterday's is still running.", { sunrise: clock(day.sunrise, day) })}
              <button type="button" className={cn(BUTTON, "h-10")} onClick={() => pick(addDays(date, -1))}>
                {tr("Show yesterday's")}
              </button>
            </p>
          )}
          {render(day, now)}
        </div>
      ) : null}
    </>
  )
}

export const running = (s: { start: string; end: string }, now: number) => Date.parse(s.start) <= now && now < Date.parse(s.end)
