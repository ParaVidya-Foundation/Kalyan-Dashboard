"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, m } from "framer-motion"
import { Baby, Briefcase, Calendar, Check, Clock, GraduationCap, Heart, HeartPulse, Home, Pencil, Plane, Trash2, User, Users, type LucideIcon } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { PlaceSearch } from "@/components/astro/place-search"
import { DateInput } from "@/components/forms/date-input"
import { CONTROL, FormAlert, FormField, PICKER, PrimaryButton, SelectInput, Segmented, focusFirstInvalid } from "@/components/forms/form-kit"
import { EVENT_GROUPS, EVENT_KINDS, MAX_EVENTS, METHOD_IDS, PRECISIONS, SETTINGS, ruleOf, type EventGroup, type EventKind, type Precision } from "@/lib/astro/rectification/rules"
import type { LifeEvent } from "@/lib/astro/rectification/schema"
import { parseTime } from "@/lib/astro/time"
import { MIN_DATE, formatCoordinates } from "@/lib/birth-form"
import { formatBirthDate } from "@/lib/format-birth"
import { useTr } from "@/lib/i18n"
import { middleOfYear, ownBirth, parseOffset, today, type Draft } from "@/lib/rectification/client"
import { cn } from "@/lib/utils"
import { METHOD_TEXT } from "./text"

const STEPS = ["Birth details", "Birth time", "Life events", "Review"] as const
const GENDERS = [["male", "Male"], ["female", "Female"], ["other", "Other"]] as const
const SPANS = [5, 15, 30, 60]
const GROUP_ICON: Record<EventGroup, LucideIcon> = { education: GraduationCap, career: Briefcase, relationships: Heart, children: Baby, moves: Plane, money: Home, health: HeartPulse, family: Users }
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
const QUIET = cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100", RING)
const CHIP = cn("inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors", RING)
const chip = (on: boolean) => cn(CHIP, on ? "border-amber-500 bg-amber-50 text-stone-900" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400")

type Errors = Record<string, string>
type Change = (patch: Partial<Draft>) => void

function check(d: Draft, step: number): Errors {
  const e: Errors = {}
  if (step === 0) {
    if (!d.name.trim()) e.name = "Enter a full name."
    if (!d.date) e.date = "Enter the full date of birth."
    else if (d.date < MIN_DATE || d.date > today()) e.date = "Enter a date of birth in the past."
    if (!d.place) e.place = "Choose the birth place from the list."
  }
  if (step === 1) {
    if (d.known) {
      if (!parseTime(d.time)) e.time = "Enter the time of birth."
      if (!(d.minutes >= 1 && d.minutes <= 720)) e.minutes = "Enter 1 to 720 minutes."
    } else {
      if (!parseTime(d.from)) e.from = "Enter a time."
      if (!parseTime(d.to)) e.to = "Enter a time."
    }
    if (parseOffset(d.offset) === null) e.offset = "Enter hours and minutes, such as +5:30."
  }
  if (step === 2 && !d.events.length) e.events = "Add at least one life event."
  if (step === 2 && d.events.some((x) => x.date < d.date)) e.events = "An event can't be before the birth."
  if (step === 3 && !d.methods.length) e.methods = "Choose at least one method."
  return e
}

/** Four short steps. What is typed is handed up at once, so nothing is lost by going back or reloading. */
export function Wizard({ draft, onChange, onSubmit, busy, problem }: { draft: Draft; onChange: Change; onSubmit: () => void; busy: boolean; problem: string | null }) {
  const tr = useTr()
  const form = useRef<HTMLFormElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [errors, setErrors] = useState<Errors>({})
  const { step } = draft
  const change: Change = (patch) => {
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))))
    onChange(patch)
  }
  const go = (to: number) => {
    setErrors({})
    onChange({ step: to })
    // Tell screen readers and phones that a new step began.
    setTimeout(() => {
      title.current?.focus({ preventScroll: true })
      form.current?.scrollIntoView({ block: "nearest" })
    }, 60)
  }
  const next = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    // The last step answers for all of them: a kept draft may have skipped one.
    for (let s = step === 3 ? 0 : step; s <= step; s++) {
      const found = check(draft, s)
      if (!Object.keys(found).length) continue
      if (s !== step) onChange({ step: s })
      setErrors(found)
      return focusFirstInvalid(form.current)
    }
    if (step < 3) go(step + 1)
    else onSubmit()
  }

  return (
    <form ref={form} onSubmit={next} noValidate aria-busy={busy} className="scroll-mt-24 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(68,50,10,0.05),0_24px_60px_-28px_rgba(120,80,10,0.25)] sm:p-8">
      <ol className="mb-7 grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}>
            <button type="button" disabled={i >= step || busy} onClick={() => go(i)} className={cn("group w-full rounded-lg text-left disabled:cursor-default", RING)}>
              <span className="block h-1.5 overflow-hidden rounded-full bg-stone-200">
                <m.span className="block h-full origin-left rounded-full bg-amber-500" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} />
              </span>
              <span className={cn("mt-2 flex items-center gap-1 text-xs sm:text-sm", i === step ? "font-semibold text-stone-900" : "hidden text-stone-600 sm:flex", i < step && "group-hover:underline")}>
                {i < step && <Check className="size-3.5 text-amber-700" aria-hidden />}
                {tr(label)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        <m.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }}>
          <h2 ref={title} tabIndex={-1} className="font-playfair text-2xl text-stone-900 outline-none">{tr(STEPS[step])}</h2>
          {step === 0 && <BirthStep d={draft} errors={errors} change={change} />}
          {step === 1 && <TimeStep d={draft} errors={errors} change={change} />}
          {step === 2 && <EventStep d={draft} error={errors.events} change={change} />}
          {step === 3 && <ReviewStep d={draft} error={errors.methods} change={change} go={go} />}
        </m.div>
      </AnimatePresence>

      {problem && step === 3 && <div className="mt-6"><FormAlert>{tr(problem)}</FormAlert></div>}
      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? <button type="button" disabled={busy} onClick={() => go(step - 1)} className={QUIET}>{tr("Back")}</button> : <span />}
        <PrimaryButton busy={busy} busyLabel="Comparing possible times…" className="sm:w-auto sm:min-w-52">{tr(step === 3 ? "Find the best-supported time" : "Continue")}</PrimaryButton>
      </div>
    </form>
  )
}

const Lead = ({ children }: { children: string }) => {
  const tr = useTr()
  return <p className="mt-1.5 max-w-2xl text-pretty text-[15px] text-stone-600">{tr(children)}</p>
}

function BirthStep({ d, errors, change }: { d: Draft; errors: Errors; change: Change }) {
  const tr = useTr()
  const { status } = useAuth()
  const [own, setOwn] = useState<Awaited<ReturnType<typeof ownBirth>>>(null)
  useEffect(() => {
    if (status === "signed-in") ownBirth().then(setOwn, () => {})
  }, [status])
  const offered = own && !d.date && !d.place
  return (
    <>
      <Lead>Whose birth time do you want to check?</Lead>
      {offered && (
        <button
          type="button"
          onClick={() => change({ name: own.name, gender: own.gender, date: own.date, place: own.place, time: own.time, offset: "" })}
          className={cn("mt-4", chip(false))}
        >
          <User className="size-4 text-amber-700" aria-hidden /> {tr("Use my saved birth details")}
        </button>
      )}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <FormField label="Full name" icon={User} required error={errors.name}>
          {(p) => <input {...p} type="text" autoComplete="off" autoCapitalize="words" maxLength={120} value={d.name} onChange={(e) => change({ name: e.target.value })} className={cn(CONTROL, "pl-10")} />}
        </FormField>
        <Segmented legend="Gender" name="rectification-gender" options={GENDERS} value={d.gender} onChange={(gender) => change({ gender })} />
        <FormField label="Date of birth" icon={Calendar} required error={errors.date}>
          {(p) => <DateInput {...p} min={MIN_DATE} max={today()} value={d.date} onChange={(date) => change({ date })} className={cn(CONTROL, "pl-10 pr-2")} />}
        </FormField>
        <FormField label="Place of birth" required error={errors.place} hint={d.place ? `${formatCoordinates(d.place)} · ${d.place.timezone}` : "Type a few letters, then choose from the list."}>
          {({ "aria-invalid": invalid, "aria-describedby": describedBy, id }) => (
            <PlaceSearch id={id} invalid={!!invalid} describedBy={describedBy} required icon inputClassName={CONTROL} placeholder="City, town or village" noMatch="No match. Try a nearby larger town." value={d.place} onChange={(place) => change({ place })} />
          )}
        </FormField>
      </div>
    </>
  )
}

function TimeStep({ d, errors, change }: { d: Draft; errors: Errors; change: Change }) {
  const tr = useTr()
  const [custom, setCustom] = useState(!SPANS.includes(d.minutes))
  const time = (key: "time" | "from" | "to", label: string) => (
    <FormField label={label} icon={Clock} required error={errors[key]}>
      {(p) => <input {...p} type="time" value={d[key]} onChange={(e) => change({ [key]: e.target.value })} className={cn(CONTROL, PICKER, "pl-10 pr-2")} />}
    </FormField>
  )
  return (
    <>
      <Lead>A narrow range needs fewer events. Choose it generously all the same: a time outside it can't be found.</Lead>
      <div className="mt-6 grid gap-6">
        <div className="max-w-md">
          <Segmented legend="Do you know the time?" name="rectification-known" options={[["yes", "Roughly"], ["no", "Not at all"]]} value={d.known ? "yes" : "no"} onChange={(v) => change({ known: v === "yes" })} />
        </div>
        {d.known ? (
          <>
            <div className="max-w-xs">{time("time", "Time you have")}</div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-stone-800">{tr("How far off could it be?")}</legend>
              <div className="flex flex-wrap gap-2">
                {SPANS.map((minutes) => (
                  <button key={minutes} type="button" aria-pressed={!custom && d.minutes === minutes} onClick={() => (setCustom(false), change({ minutes }))} className={chip(!custom && d.minutes === minutes)}>{minutes === 60 ? tr("±1 hour") : tr("±{n} minutes", { n: minutes })}</button>
                ))}
                <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={chip(custom)}>{tr("Custom")}</button>
              </div>
            </fieldset>
            {custom && (
              <FormField label="Minutes either way" error={errors.minutes} className="max-w-xs">
                {(p) => <input {...p} type="number" inputMode="numeric" min={1} max={720} value={d.minutes || ""} onChange={(e) => change({ minutes: Math.round(Number(e.target.value)) || 0 })} className={CONTROL} />}
              </FormField>
            )}
          </>
        ) : (
          <div>
            <div className="grid max-w-md gap-4 min-[420px]:grid-cols-2">{time("from", "Earliest")}{time("to", "Latest")}</div>
            <p className="mt-2 text-[13px] text-stone-600">{tr("The same time twice means the whole day. A latest time before the earliest means the next day.")}</p>
          </div>
        )}
        <details className="group border-t border-stone-200 pt-4" open={!!errors.offset || !!d.offset || undefined}>
          <summary className={cn("w-fit cursor-pointer rounded text-sm font-medium text-stone-700", RING)}>{tr("Clock used at birth")}</summary>
          <FormField label="Difference from UTC" className="mt-3 max-w-xs" error={errors.offset} hint="Only for old births, when a town kept its own time. Otherwise leave it empty: summer time and past clock changes are looked up.">
            {(p) => <input {...p} type="text" autoComplete="off" placeholder="+5:30" value={d.offset} onChange={(e) => change({ offset: e.target.value })} className={CONTROL} />}
          </FormField>
        </details>
      </div>
    </>
  )
}

const KINDS_OF = (group: EventGroup) => Object.fromEntries(EVENT_KINDS.filter((k) => ruleOf(k).group === group).map((k) => [k, ruleOf(k).label]))
const PRECISION_OPTIONS = Object.fromEntries(Object.entries(PRECISIONS).map(([k, p]) => [k, p.label])) as Record<Precision, string>
export const eventDate = (e: LifeEvent) => (e.precision === "year" ? e.date.slice(0, 4) : formatBirthDate(e.date))

function EventStep({ d, error, change }: { d: Draft; error?: string; change: Change }) {
  const tr = useTr()
  const [editing, setEditing] = useState<{ at: number; event: LifeEvent } | null>(null)
  const areas = new Set(d.events.map((e) => ruleOf(e.kind).group)).size
  const { minimum, good } = SETTINGS
  const save = (event: LifeEvent) => {
    const events = [...d.events]
    events.splice(editing!.at, 1, event)
    change({ events: events.sort((a, b) => a.date.localeCompare(b.date)) })
    setEditing(null)
  }
  return (
    <>
      <Lead>Add things that happened, with dates. Exact days from different areas of life count the most.</Lead>
      <p className="mt-3 text-sm text-stone-700" aria-live="polite">
        {tr("{events} events in {areas} areas.", { events: d.events.length, areas })}{" "}
        <span className="text-stone-600">{d.events.length < minimum.events || areas < minimum.groups ? tr("Fewer than {events} events in {areas} areas always stay inconclusive.", { events: minimum.events, areas: minimum.groups }) : tr("The strongest rating needs {events} events in {areas} areas.", { events: good.events, areas: good.groups })}</span>
      </p>
      {error && <div className="mt-3"><FormAlert>{tr(error)}</FormAlert></div>}

      {!!d.events.length && (
        <ul className="mt-4 divide-y divide-stone-200 rounded-2xl border border-stone-200">
          {d.events.map((e, i) => {
            const Icon = GROUP_ICON[ruleOf(e.kind).group]
            return (
              <li key={`${e.kind}${e.date}${i}`} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-800"><Icon className="size-[18px]" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-stone-900">{tr(ruleOf(e.kind).label)}</span>
                  <span className="block text-sm text-stone-600">{eventDate(e)} · {tr(PRECISIONS[e.precision].label)}</span>
                  {e.note && <span className="block break-words text-sm text-stone-600">{e.note}</span>}
                </span>
                <button type="button" aria-label={tr("Edit {name}", { name: tr(ruleOf(e.kind).label) })} onClick={() => setEditing({ at: i, event: e })} className={cn(QUIET, "size-11 px-0")}><Pencil className="size-4" aria-hidden /></button>
                <button type="button" aria-label={tr("Delete {name}", { name: tr(ruleOf(e.kind).label) })} onClick={() => (setEditing(null), change({ events: d.events.filter((_, j) => j !== i) }))} className={cn(QUIET, "size-11 px-0")}><Trash2 className="size-4" aria-hidden /></button>
              </li>
            )
          })}
        </ul>
      )}

      {editing ? (
        <EventEditor key={`${editing.at}${ruleOf(editing.event.kind).group}`} birth={d.date} initial={editing.event} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        d.events.length < MAX_EVENTS && (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium text-stone-800">{tr("Add an event")}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(EVENT_GROUPS) as EventGroup[]).map((g) => {
                const Icon = GROUP_ICON[g]
                return (
                  <button key={g} type="button" onClick={() => setEditing({ at: d.events.length, event: { kind: Object.keys(KINDS_OF(g))[0] as EventKind, date: "", precision: "day" } })} className={cn(chip(false), "min-h-16 flex-col items-start justify-center gap-1 py-2.5 text-left hover:border-amber-400 hover:bg-amber-50/50")}>
                    <Icon className="size-[18px] text-amber-800" aria-hidden />
                    {tr(EVENT_GROUPS[g])}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      )}
    </>
  )
}

function EventEditor({ birth, initial, onSave, onCancel }: { birth: string; initial: LifeEvent; onSave: (e: LifeEvent) => void; onCancel: () => void }) {
  const tr = useTr()
  const box = useRef<HTMLFieldSetElement>(null)
  const [e, setE] = useState(initial)
  const [year, setYear] = useState(initial.precision === "year" ? initial.date.slice(0, 4) : "")
  const [error, setError] = useState<string>()
  useEffect(() => box.current?.querySelector<HTMLElement>("select")?.focus(), [])
  const kinds = useMemo(() => KINDS_OF(ruleOf(initial.kind).group), [initial.kind])
  const yearly = e.precision === "year"
  const save = () => {
    const [low, high] = [birth.slice(0, 4), today().slice(0, 4)]
    const bad = yearly ? !/^\d{4}$/.test(year) || year < low || year > high : !e.date || e.date < birth || e.date > today()
    if (bad) {
      setError("Enter a date between the birth and today.")
      return focusFirstInvalid(box.current)
    }
    const note = e.note?.trim()
    onSave({ kind: e.kind, precision: e.precision, date: yearly ? middleOfYear(year, birth) : e.date, ...(note && { note }) })
  }
  return (
    <fieldset
      ref={box}
      // Return saves this event; it must not send the whole form.
      onKeyDown={(k) => k.key === "Enter" && (k.target as HTMLElement).tagName === "INPUT" && (k.preventDefault(), save())}
      className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5"
    >
      <legend className="sr-only">{tr("Add an event")}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="What happened?">{(p) => <SelectInput {...p} options={kinds} value={e.kind} onChange={(kind) => setE({ ...e, kind: kind as EventKind })} />}</FormField>
        <FormField label="How well do you know the date?">{(p) => <SelectInput {...p} options={PRECISION_OPTIONS} value={e.precision} onChange={(v) => (setError(undefined), setE({ ...e, precision: v as Precision }))} />}</FormField>
        {yearly ? (
          <FormField label="Year" required error={error}>{(p) => <input {...p} type="text" inputMode="numeric" maxLength={4} value={year} onChange={(v) => (setError(undefined), setYear(v.target.value.replace(/\D/g, "")))} className={CONTROL} />}</FormField>
        ) : (
          <FormField label={e.precision === "day" ? "Date" : "Closest date"} icon={Calendar} required error={error}>
            {(p) => <DateInput {...p} min={birth} max={today()} value={e.date} onChange={(date) => (setError(undefined), setE({ ...e, date }))} className={cn(CONTROL, "pl-10 pr-2")} />}
          </FormField>
        )}
        <FormField label="Note (optional)" hint="Only for you. It doesn't change the result.">{(p) => <input {...p} type="text" maxLength={200} autoComplete="off" value={e.note ?? ""} onChange={(v) => setE({ ...e, note: v.target.value })} className={CONTROL} />}</FormField>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={save} className={cn("inline-flex min-h-11 items-center rounded-xl bg-stone-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-stone-700", RING)}>{tr("Save event")}</button>
        <button type="button" onClick={onCancel} className={QUIET}>{tr("Cancel")}</button>
      </div>
    </fieldset>
  )
}

function ReviewStep({ d, error, change, go }: { d: Draft; error?: string; change: Change; go: (step: number) => void }) {
  const tr = useTr()
  const row = (step: number, label: string, children: ReactNode) => (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <dt className="text-sm text-stone-600">{tr(label)}</dt>
        <dd className="mt-0.5 break-words text-stone-900">{children}</dd>
      </div>
      <button type="button" onClick={() => go(step)} aria-label={tr("Edit {name}", { name: tr(label) })} className={cn(QUIET, "-mr-2 shrink-0 text-amber-800")}>{tr("Edit")}</button>
    </div>
  )
  return (
    <>
      <Lead>Check everything once. Nothing is stored unless you save the report afterwards.</Lead>
      <dl className="mt-6 divide-y divide-stone-200 rounded-2xl border border-stone-200">
        {row(0, "Birth details", <>{d.name} · {formatBirthDate(d.date)}<br /><span className="text-stone-600">{d.place?.name}</span></>)}
        {row(1, "Birth time", d.known ? `${d.time} · ${tr("±{n} minutes", { n: d.minutes })}` : d.from === d.to ? tr("Whole day") : `${d.from} – ${d.to}`)}
        {row(2, "Life events", (
          <ul className="space-y-0.5">
            {d.events.map((e, i) => <li key={i}>{tr(ruleOf(e.kind).label)} <span className="text-stone-600">· {eventDate(e)} · {tr(PRECISIONS[e.precision].label)}</span></li>)}
          </ul>
        ))}
      </dl>
      <fieldset className="mt-6">
        <legend className="text-sm font-medium text-stone-800">{tr("Methods")}</legend>
        <p className="mb-3 mt-1 text-[13px] text-stone-600">{tr("Each method is judged by its own rules and shown separately. They are never added up.")}</p>
        <div className="grid gap-2 md:grid-cols-3">
          {METHOD_IDS.map((id) => {
            const on = d.methods.includes(id)
            return (
              <label key={id} className={cn("flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500", on ? "border-amber-500 bg-amber-50/60" : "border-stone-300 hover:border-stone-400")}>
                <input type="checkbox" checked={on} aria-invalid={error ? true : undefined} onChange={() => change({ methods: on ? d.methods.filter((x) => x !== id) : [...d.methods, id] })} className="mt-0.5 size-5 shrink-0 accent-amber-700" />
                <span>
                  <span className="block font-semibold text-stone-900">{tr(METHOD_TEXT[id].name)}</span>
                  <span className="mt-1 block text-[13px] leading-snug text-stone-600">{tr(METHOD_TEXT[id].about)}</span>
                </span>
              </label>
            )
          })}
        </div>
        {error && <div className="mt-3"><FormAlert>{tr(error)}</FormAlert></div>}
      </fieldset>
    </>
  )
}
