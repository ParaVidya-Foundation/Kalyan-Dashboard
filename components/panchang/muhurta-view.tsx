"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { CircleDot, CircleSlash, Sparkles, ThumbsUp } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { CONTROL, FormField } from "@/components/forms/form-kit"
import { RemindMe } from "@/components/notices/reminders"
import { Disclosure, Legend, Panel, Segmented } from "@/components/viz/kit"
import { useAccountChartList } from "@/lib/account-charts"
import { NAKSHATRAS, SIGNS } from "@/lib/astro/constants"
import type { DayPanchang } from "@/lib/astro/day"
import { gradeDay, type Grade, type MuhurtaWindow, type Person } from "@/lib/astro/muhurta"
import { clock } from "@/lib/day-store"
import { mergeKundlis } from "@/lib/saved-kundlis"
import { useKundliStore, useStoreHydrated } from "@/lib/store"
import { cn } from "@/lib/utils"
import { DayFrame, running } from "./day-frame"
import { DayTimeline } from "./timeline"
import { Tx, tr, useTr } from "@/lib/i18n"

const GRADE: Record<Grade, { label: string; color: string; soft: string; Icon: typeof Sparkles }> = {
  best: { label: "Best", color: "#0B7A53", soft: "bg-emerald-100 text-emerald-900", Icon: Sparkles },
  good: { label: "Good", color: "#5DB894", soft: "bg-emerald-50 text-emerald-900", Icon: ThumbsUp },
  mixed: { label: "Mixed", color: "#C98A0B", soft: "bg-amber-100 text-amber-900", Icon: CircleDot },
  avoid: { label: "Avoid", color: "#D1495B", soft: "bg-rose-100 text-rose-900", Icon: CircleSlash },
}

export function MuhurtaView() {
  const tr = useTr()
  const ready = useStoreHydrated()
  const userId = useAuth().user?.id ?? null
  const saved = useKundliStore((s) => s.savedCharts)
  const { charts } = useAccountChartList()
  const [key, setKey] = useState("")
  const people = useMemo(
    () =>
      mergeKundlis(ready ? saved : [], charts, userId).flatMap((k) => {
        const nakshatra = NAKSHATRAS.findIndex((n) => n.name === k.facts?.nakshatra)
        const moonSign = SIGNS.findIndex((s) => s.name === k.facts?.moonSign)
        return nakshatra < 0 || moonSign < 0 ? [] : [{ key: k.key, name: k.input.name, person: { nakshatra, moonSign } as Person }]
      }),
    [ready, saved, charts, userId],
  )
  const who = people.find((p) => p.key === key)

  return (
    <DayFrame
      title="Muhurta"
      intro="The good hours of a day at your place, and the hours to avoid, with the reason for each."
      controls={
        <FormField
          label="For"
          className="@2xl:col-span-2"
          hint={
            people.length ? (
              "Choose a saved Kundli to count that person's birth star and Moon sign too."
            ) : (
              <>
                <Tx k="To make this personal, {link} first." v={{ link: <Link href="/" className="font-medium text-stone-900 underline underline-offset-2">{tr("create a Kundli")}</Link> }} />
              </>
            )
          }
        >
          {(props) => (
            <select {...props} value={who ? key : ""} onChange={(e) => setKey(e.target.value)} className={cn(CONTROL, "cursor-pointer appearance-auto")}>
              <option value="">{tr("Everyone")}</option>
              {people.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
      }
    >
      {(day, now) => <Content day={day} now={now} who={who} />}
    </DayFrame>
  )
}

function Content({ day, now, who }: { day: DayPanchang; now: number; who?: { name: string; person: Person } }) {
  const tr = useTr()
  const [show, setShow] = useState<"good" | "all">("good")
  const person = who?.person
  const windows = useMemo(() => gradeDay(day, person), [day, person])
  const good = windows.filter((w) => w.grade === "best" || w.grade === "good")
  const shown = show === "all" ? windows : good
  const current = windows.find((w) => running(w, now))
  const next = good.find((w) => Date.parse(w.start) > now)
  const live = !!current

  return (
    <>
      {live && (
        <p aria-live="polite" className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 text-gray-900">
          <GradeTag grade={current.grade} /> <span className="ml-1">{tr("right now, until {end}.", { end: clock(current.end, day) })}</span>{" "}
          {current.grade !== "best" && current.grade !== "good" && (next ? tr("The next good time starts at {start}.", { start: clock(next.start, day) }) : tr("No good time is left before the next sunrise."))}
        </p>
      )}

      <Panel title={who ? tr("The day for {name}", { name: who.name }) : "The day"} note="From sunrise to the next sunrise. The shaded part is night.">
        <DayTimeline
          day={day}
          now={now}
          lanes={[{ name: "Muhurta", marks: windows.map((w) => ({ name: GRADE[w.grade].label, start: w.start, end: w.end, color: GRADE[w.grade].color, note: names(w).join(", ") })) }]}
        />
        <div className="mt-3">
          <Legend items={Object.values(GRADE).map((g) => ({ color: g.color, label: g.label }))} />
        </div>
      </Panel>

      <Panel
        title={show === "all" ? "Every window" : "Good windows"}
        actions={<Segmented label="Windows to show" value={show} onChange={setShow} options={[{ value: "good", label: "Best and good" }, { value: "all", label: "All" }]} />}
      >
        {shown.length ? (
          <ul className="space-y-2.5">
            {shown.map((w) => (
              <Window key={w.start} w={w} day={day} on={running(w, now)} past={live && Date.parse(w.end) <= now} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-amber-100 bg-white/80 px-4 py-6 text-center text-sm text-gray-700">
            {who ? tr("No good window for {name} on this day. Try the next day, or show all windows to see why.", { name: who.name }) : tr("No good window on this day. Try the next day, or show all windows to see why.")}
          </p>
        )}
      </Panel>

      <Disclosure title="How the grades are made">
        <div className="max-w-3xl space-y-3 text-sm leading-relaxed text-gray-700">
          <p>{tr("Each ingredient is traditional. Putting them together into four grades is Kalyan's own rule, not a classical score.")}</p>
          <ul className="space-y-1.5">
            <li>
              <b>{tr("Avoid:")}</b>{" "}{tr("Rahu Kalam, Yamaganda, Dur Muhurtam, Vishti karana or a bad Panchaka is running.")}
            </li>
            <li>
              <b>{tr("Good:")}</b>{" "}{tr("none of those, and the Choghadiya is Amrit, Shubh, Labh or Char.")}
            </li>
            <li>
              <b>{tr("Best:")}</b>{" "}{tr("good, and Abhijit or the Amrit Choghadiya is running.")}
            </li>
            <li>
              <b>{tr("Mixed:")}</b>{" "}{tr("everything else.")}
            </li>
            <li>
              <b>{tr("For a person:")}</b>{" "}{tr("Good and Best also need a favourable Tarabala (counted from the birth star) and Chandrabala (the Moon's house from their own Moon).")}
            </li>
          </ul>
          <p>{tr("Panchaka is the remainder when tithi, weekday, nakshatra and rising sign are added and divided by 9.")}</p>
          <p>{tr("This doesn't choose dates for a wedding, a housewarming or another ceremony. Those follow further rules that aren't checked here, so ask a priest or an astrologer.")}</p>
        </div>
      </Disclosure>
    </>
  )
}

/** Reasons without repeats: a long window can meet the same Panchaka twice. */
const names = (w: MuhurtaWindow) => [...new Set(w.reasons.map((r) => r.name))]

const GradeTag = ({ grade }: { grade: Grade }) => {
  const tr = useTr()
  const { label, soft, Icon } = GRADE[grade]
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", soft)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {tr(label)}
    </span>
  )
}

function length(w: MuhurtaWindow) {
  const minutes = Math.max(1, Math.round((Date.parse(w.end) - Date.parse(w.start)) / 60000))
  const h = Math.floor(minutes / 60)
  return [h && tr("{value} h", { value: h }), minutes % 60 && tr("{value} min", { value: minutes % 60 })].filter(Boolean).join(" ")
}

function Window({ w, day, on, past }: { w: MuhurtaWindow; day: DayPanchang; on: boolean; past: boolean }) {
  const tr = useTr()
  return (
    <li aria-current={on ? "time" : undefined} className={cn("rounded-2xl border bg-white/80 px-4 py-3", on ? "border-rose-300 ring-1 ring-rose-200" : "border-amber-100")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <GradeTag grade={w.grade} />
        <span className="font-semibold tabular-nums text-gray-900">
          {tr("{start} to {end}", { start: clock(w.start, day), end: clock(w.end, day) })}
        </span>
        <span className="text-sm text-gray-600">{tr(length(w))}</span>
        {on && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">{tr("Now")}</span>}
        {past && <span className="text-sm text-gray-600">{tr("Passed")}</span>}
        {!on && !past && (w.grade === "best" || w.grade === "good") && <RemindMe start={w.start} end={w.end} timezone={day.place.timezone} title={tr("Good hours")} />}
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {w.reasons.map((r) => {
          const whole = r.start === w.start && r.end === w.end
          return (
            <li key={r.name + r.start} className={cn("rounded-full px-2.5 py-1", r.good ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900")}>
              {tr(r.name)}
              {!whole && (
                <span className="tabular-nums">
                  {" "}
                  {tr("{start} to {end}", { start: clock(r.start, day), end: clock(r.end, day) })}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </li>
  )
}
