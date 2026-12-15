"use client"

import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from "react"
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { PICKER } from "@/components/forms/form-kit"
import { addMonths, dayOffset, monthDays, shiftDate } from "@/lib/calendar"
import { dateTime, useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type View = "days" | "months" | "years"
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "min" | "max" | "onChange"> & {
  /** YYYY-MM-DD, or "" while the date is empty or incomplete. */
  value: string
  min: string
  max: string
  onChange: (date: string) => void
}

const WIDTH = 328
const HEIGHT = 396
const GAP = 8
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
const NAV = cn("grid h-9 w-9 place-items-center rounded-full text-stone-600 transition-colors hover:bg-amber-50 hover:text-stone-900 disabled:pointer-events-none disabled:opacity-30", FOCUS)
const noon = (date: string) => new Date(`${date}T12:00:00Z`)
const cell = (on: boolean, now: boolean) =>
  cn(
    "grid place-items-center tabular-nums transition-colors disabled:pointer-events-none disabled:text-stone-300",
    FOCUS,
    on ? "bg-yellow-500 font-semibold text-stone-900 focus-visible:ring-offset-2" : cn("text-stone-800 hover:bg-amber-100", now && "font-semibold text-amber-800 ring-1 ring-inset ring-amber-400"),
  )

/**
 * A date that can be typed or picked from a calendar. The calendar button lies over the field's
 * leading icon (`pl-10`); on touch screens, where dates can't be typed, it covers the whole field.
 * Browsers without the Popover API keep their own date picker.
 */
export function DateInput({ value, min, max, onChange, className, ...props }: Props) {
  const tr = useTr()
  const id = useId()
  const popover = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [supported, setSupported] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => setSupported("popover" in HTMLElement.prototype), [])

  useEffect(() => {
    if (!open) return
    const place = () => {
      const field = button.current?.parentElement?.getBoundingClientRect()
      const el = popover.current
      if (!field || !el) return
      const below = field.bottom + GAP
      const top = below + HEIGHT <= innerHeight - GAP ? below : field.top - GAP - HEIGHT
      el.style.left = `${Math.max(GAP, Math.min(field.left, document.documentElement.clientWidth - WIDTH - GAP))}px`
      el.style.top = `${Math.max(GAP, Math.min(top, innerHeight - HEIGHT - GAP))}px`
    }
    place()
    addEventListener("resize", place)
    addEventListener("scroll", place, true)
    return () => {
      removeEventListener("resize", place)
      removeEventListener("scroll", place, true)
    }
  }, [open])

  return (
    <div className="relative min-w-0 flex-1">
      <input
        {...props}
        type="date"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Firefox opens its own picker on a click; there is only one calendar here.
        onClick={supported ? (e) => e.preventDefault() : undefined}
        className={cn(className, PICKER, supported && "[&::-webkit-calendar-picker-indicator]:pointer-events-none")}
      />
      {supported && (
        <>
          <button
            ref={button}
            type="button"
            popoverTarget={id}
            aria-label={tr("Open calendar")}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={cn("absolute inset-y-0 left-0 w-10 rounded-l-xl pointer-coarse:w-full pointer-coarse:rounded-xl", FOCUS)}
          />
          <div
            ref={popover}
            id={id}
            popover="auto"
            role="dialog"
            aria-label={tr("Choose a date")}
            onToggle={(e) => e.target === e.currentTarget && setOpen(e.newState === "open")}
            style={{ width: WIDTH, height: HEIGHT }}
            className="fixed inset-auto m-0 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-[0_24px_60px_-16px_rgba(68,50,10,0.35)]"
          >
            {open && (
              <Calendar
                value={value}
                min={min}
                max={max}
                onPick={(date) => {
                  onChange(date)
                  popover.current?.hidePopover()
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Without a date it asks for the year, then the month, then the day: the quickest way to a birth date. */
function Calendar({ value, min, max, onPick }: { value: string; min: string; max: string; onPick: (date: string) => void }) {
  const tr = useTr()
  const clamp = (d: string) => (d < min ? min : d > max ? max : d)
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
  const [cursor, setCursor] = useState(() => clamp(value || `${now.getFullYear() - 25}-01-01`))
  const [view, setView] = useState<View>(value ? "days" : "years")
  const body = useRef<HTMLDivElement>(null)
  // Arrow keys and a change of view move the focus; the previous/next buttons keep it.
  const follow = useRef(true)

  const year = Number(cursor.slice(0, 4))
  const month = Number(cursor.slice(5, 7))
  const firstYear = Number(min.slice(0, 4))
  const lastYear = Number(max.slice(0, 4))

  useEffect(() => {
    const el = body.current?.querySelector<HTMLElement>("[data-current]")
    if (!el) return
    const list = el.closest<HTMLElement>("[data-scroll]")
    if (list && follow.current) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2
    if (follow.current) el.focus({ preventScroll: true })
    follow.current = false
  }, [cursor, view])

  const show = (v: View) => {
    follow.current = true
    setView(v)
  }
  const go = (date: string, keyboard = false) => {
    follow.current = keyboard
    setCursor(clamp(date))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: view === "days" ? -7 : view === "months" ? -3 : -4, ArrowDown: view === "days" ? 7 : view === "months" ? 3 : 4 }[e.key]
    const page = { PageUp: -1, PageDown: 1 }[e.key]
    let to: string | undefined
    if (step) to = view === "days" ? shiftDate(cursor, step) : addMonths(cursor, view === "months" ? step : step * 12)
    else if (page) to = addMonths(cursor, page * (view === "years" ? 120 : view === "months" || e.shiftKey ? 12 : 1))
    else if (view === "days" && e.key === "Home") to = shiftDate(cursor, -noon(cursor).getUTCDay())
    else if (view === "days" && e.key === "End") to = shiftDate(cursor, 6 - noon(cursor).getUTCDay())
    if (!to) return
    e.preventDefault()
    go(to, true)
  }

  const months = Array.from({ length: 12 }, (_, i) => i + 1)
  const inMonth = (m: number) => `${cursor.slice(0, 4)}-${String(m).padStart(2, "0")}`
  const format = (options: Intl.DateTimeFormatOptions) => dateTime("en-IN", { ...options, timeZone: "UTC" })
  const monthName = format({ month: "long" })
  const shortMonth = format({ month: "short" })
  const weekday = format({ weekday: "short" })
  const fullDate = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" })
  const pill = (v: View) =>
    cn("inline-flex h-9 items-center gap-1 rounded-full px-3 text-[15px] font-semibold transition-colors", FOCUS, view === v ? "bg-amber-100 text-amber-950" : "text-stone-900 hover:bg-amber-50")

  return (
    <div className="flex h-full flex-col p-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:duration-150">
      <div className="flex items-center justify-between">
        <button type="button" className={NAV} aria-label={tr("Previous month")} disabled={cursor.slice(0, 7) <= min.slice(0, 7)} onClick={() => go(addMonths(cursor, -1))}>
          <ChevronLeft aria-hidden className="h-[18px] w-[18px]" />
        </button>
        <div className="flex min-w-0 items-center">
          <button type="button" className={pill("months")} aria-label={`${monthName.format(noon(cursor))}. ${tr("Choose the month")}`} aria-expanded={view === "months"} onClick={() => show(view === "months" ? "days" : "months")}>
            {monthName.format(noon(cursor))}
            <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 text-stone-500 transition-transform", view === "months" && "rotate-180")} />
          </button>
          <button type="button" className={pill("years")} aria-label={`${year}. ${tr("Choose the year")}`} aria-expanded={view === "years"} onClick={() => show(view === "years" ? "days" : "years")}>
            {year}
            <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 text-stone-500 transition-transform", view === "years" && "rotate-180")} />
          </button>
        </div>
        <button type="button" className={NAV} aria-label={tr("Next month")} disabled={cursor.slice(0, 7) >= max.slice(0, 7)} onClick={() => go(addMonths(cursor, 1))}>
          <ChevronRight aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </div>

      <div ref={body} onKeyDown={onKeyDown} className="mt-2 min-h-0 flex-1 border-t border-stone-100 pt-2">
        {view === "years" && (
          <div data-scroll role="group" aria-label={tr("Choose the year")} className="relative -mx-1 grid h-full grid-cols-4 gap-1 overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin]">
            {Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i).map((y) => (
              <button
                key={y}
                type="button"
                data-current={y === year || undefined}
                tabIndex={y === year ? 0 : -1}
                aria-pressed={!!value && y === year}
                onClick={() => {
                  go(addMonths(cursor, (y - year) * 12))
                  show("months")
                }}
                className={cn(cell(!!value && y === year, y === now.getFullYear()), "h-11 rounded-xl text-[15px]")}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {view === "months" && (
          <div role="group" aria-label={tr("Choose the month")} className="grid h-full grid-cols-3 gap-2 py-1">
            {months.map((m) => (
              <button
                key={m}
                type="button"
                data-current={m === month || undefined}
                tabIndex={m === month ? 0 : -1}
                aria-pressed={!!value && m === month}
                aria-label={monthName.format(noon(`${inMonth(m)}-01`))}
                disabled={inMonth(m) < min.slice(0, 7) || inMonth(m) > max.slice(0, 7)}
                onClick={() => {
                  go(addMonths(cursor, m - month))
                  show("days")
                }}
                className={cn(cell(!!value && m === month, inMonth(m) === today.slice(0, 7)), "rounded-xl text-[15px]")}
              >
                {shortMonth.format(noon(`${inMonth(m)}-01`))}
              </button>
            ))}
          </div>
        )}

        {view === "days" && (
          <div role="group" aria-label={`${monthName.format(noon(cursor))} ${year}`}>
            <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-xs font-medium text-stone-500">
              {/* 2 January 2000 was a Sunday, the first day of the week in India. */}
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className="py-1.5">
                  {weekday.format(noon(`2000-01-0${i + 2}`))}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 justify-items-center gap-y-1">
              {monthDays(cursor).map((d, i) => (
                <button
                  key={d}
                  type="button"
                  style={i === 0 ? { gridColumnStart: dayOffset(cursor) + 1 } : undefined}
                  data-current={d === cursor || undefined}
                  tabIndex={d === cursor ? 0 : -1}
                  aria-pressed={d === value}
                  aria-current={d === today ? "date" : undefined}
                  aria-label={fullDate.format(noon(d))}
                  disabled={d < min || d > max}
                  onClick={() => onPick(d)}
                  className={cn(cell(d === value, d === today), "h-10 w-10 rounded-full text-sm")}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
