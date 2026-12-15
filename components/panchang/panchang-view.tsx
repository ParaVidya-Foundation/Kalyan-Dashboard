"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { Panel, PlanetBadge, StatTile } from "@/components/viz/kit"
import type { Choghadiya, DayPanchang, Span } from "@/lib/astro/day"
import { PLANET_ABBR } from "@/lib/astro/constants"
import { clock } from "@/lib/day-store"
import { PLANET_COLORS } from "@/lib/viz/planets"
import { cn } from "@/lib/utils"
import { DayFrame, running } from "./day-frame"
import { DayTimeline, type Lane } from "./timeline"
import { useTr } from "@/lib/i18n"

const CHOGHADIYA: Record<Choghadiya, { meaning: string; kind: "good" | "neutral" | "bad" }> = {
  Amrit: { meaning: "Best", kind: "good" },
  Shubh: { meaning: "Good", kind: "good" },
  Labh: { meaning: "Gain", kind: "good" },
  Char: { meaning: "Neutral, fine for travel", kind: "neutral" },
  Udveg: { meaning: "Bad", kind: "bad" },
  Kaal: { meaning: "Loss", kind: "bad" },
  Rog: { meaning: "Bad", kind: "bad" },
}
const KIND = { good: "#0F9D6B", neutral: "#C98A0B", bad: "#D1495B" }
/** Two quiet tones in turn: neighbours differ, but the colour itself means nothing. */
const ALTERNATE = ["#D9A441", "#8C7BC9"]

const VARA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export function PanchangView() {
  return (
    <DayFrame title="Daily Panchang" intro="What the Sun and Moon are doing from one sunrise to the next, at your place.">
      {(day, now) => <Content day={day} now={now} />}
    </DayFrame>
  )
}

function Content({ day, now }: { day: DayPanchang; now: number }) {
  const tr = useTr()
  const t = (iso: string | null) => (iso ? clock(iso, day) : "None")
  const live = now >= Date.parse(day.sunrise) && now < Date.parse(day.nextSunrise)
  const at = live ? now : Date.parse(day.sunrise)
  const current = <S extends Span>(list: S[]) => list.find((s) => running(s, at)) ?? list[0]
  const when = live ? "Now" : "At sunrise"
  const alternate = (list: Span[]) => list.map((s, i) => ({ ...s, color: ALTERNATE[i % 2] }))
  const tithis = day.tithi.map((s) => ({ ...s, name: `${s.paksha} ${s.name}` }))
  const avoid = [day.rahuKalam, day.yamaganda, day.gulikaKalam, ...day.durMuhurtam]

  const lanes: Lane[] = [
    { name: "Tithi", marks: alternate(tithis) },
    { name: "Nakshatra", marks: alternate(day.nakshatra) },
    { name: "Yoga", marks: alternate(day.yoga) },
    { name: "Karana", marks: alternate(day.karana) },
    { name: "Lagna", marks: alternate(day.lagna) },
    { name: "Kalam", marks: [day.rahuKalam, day.yamaganda, day.gulikaKalam].map((s) => ({ ...s, color: KIND.bad, label: s.name.split(" ")[0] })) },
    { name: "Muhurtam", marks: [...day.durMuhurtam.map((s) => ({ ...s, color: KIND.bad, label: "Dur" })), ...(day.abhijit ? [{ ...day.abhijit, color: KIND.good }] : [])] },
    { name: "Choghadiya", marks: day.choghadiya.map((c) => ({ ...c, color: KIND[CHOGHADIYA[c.name].kind], note: CHOGHADIYA[c.name].meaning })) },
    { name: "Hora", marks: day.hora.map((h) => ({ ...h, color: PLANET_COLORS[h.name], label: PLANET_ABBR[h.name] })) },
  ]

  return (
    <>
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @5xl:grid-cols-5">
        <div className="col-span-2 grid @5xl:col-span-1">
          <StatTile label={day.vara} value={VARA[day.weekday]} sub={tr("Ruled by {lord}", { lord: day.varaLord })} />
        </div>
        <StatTile label="Sunrise" value={t(day.sunrise)} />
        <StatTile label="Sunset" value={t(day.sunset)} />
        <StatTile label="Moonrise" value={t(day.moonrise)} />
        <StatTile label="Moonset" value={t(day.moonset)} />
      </div>

      <Panel title="The five limbs" note={tr("{when}, and everything they change to before the next sunrise.", { when })}>
        <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
          <Limb name="Tithi" when={when} list={tithis} now={current(tithis)} day={day} />
          <Limb name="Nakshatra" when={when} list={day.nakshatra} now={current(day.nakshatra)} day={day} />
          <Limb name="Yoga" when={when} list={day.yoga} now={current(day.yoga)} day={day} />
          <Limb name="Karana" when={when} list={day.karana} now={current(day.karana)} day={day} />
        </div>
        <p className="mt-3 text-sm text-gray-600">{tr("The fifth limb is the weekday, {vara}.", { vara: day.vara })}</p>
      </Panel>

      <Panel title="The day at a glance" note="Point at or tap a bar for its exact times. The shaded part is night.">
        <DayTimeline day={day} now={now} lanes={lanes} />
      </Panel>

      <Panel
        title="Periods to know"
        note="Daylight is divided into 8 parts for the Kalams and 15 for the Muhurtams, so the times follow your own sunrise and sunset."
        actions={
          <Link href="/muhurta" className="inline-flex min-h-11 items-center rounded-xl bg-yellow-500 px-4 text-sm font-semibold text-stone-900 outline-none transition-colors hover:bg-yellow-400 focus-visible:ring-4 focus-visible:ring-amber-500/40">
            {tr("Find good times")}
          </Link>
        }
      >
        <div className="grid gap-x-8 gap-y-5 @2xl:grid-cols-2">
          <Times title="Usually avoided" day={day} now={now} rows={avoid.map((s) => ({ ...s, dot: KIND.bad }))} />
          <div>
            <Times title="Auspicious" day={day} now={now} rows={day.abhijit ? [{ ...day.abhijit, dot: KIND.good }] : []} />
            {!day.abhijit && <p className="py-2 text-sm text-gray-600">{tr("Abhijit isn't used on Wednesdays.")}</p>}
          </div>
        </div>
      </Panel>

      <Panel title="Choghadiya" note="Eight parts of the day and eight of the night.">
        <DayAndNight>
          {(night) => <Times title={night ? "Night" : "Day"} day={day} now={now} rows={day.choghadiya.filter((c) => c.night === night).map((c) => ({ ...c, dot: KIND[CHOGHADIYA[c.name].kind], sub: CHOGHADIYA[c.name].meaning }))} />}
        </DayAndNight>
      </Panel>

      <Panel title="Hora" note="Each hour belongs to a planet, starting with the lord of the weekday.">
        <DayAndNight>
          {(night) => <Times title={night ? "Night" : "Day"} day={day} now={now} rows={day.hora.filter((h) => h.night === night).map((h) => ({ ...h, badge: <PlanetBadge id={h.name} size={26} /> }))} />}
        </DayAndNight>
      </Panel>

      <Panel title="Rising signs" note="When each sign comes up on the eastern horizon.">
        <Times title="Lagna" day={day} now={now} rows={day.lagna} columns />
      </Panel>

      <p className="text-sm leading-relaxed text-gray-600">
        {tr("Times are for {place} ({place2}), with the Lahiri ayanamsa. Moonrise and moonset are for the Moon's centre, as in Panchang almanacs; its edge shows about 4 minutes earlier. Some almanacs use other tables for Yamaganda and Dur Muhurtam.", { place: day.place.name, place2: day.place.timezone })}
      </p>
    </>
  )
}

const DayAndNight = ({ children }: { children: (night: boolean) => ReactNode }) => (
  <div className="grid gap-x-8 gap-y-5 @2xl:grid-cols-2">
    <div>{children(false)}</div>
    <div>{children(true)}</div>
  </div>
)

function Limb({ name, when, list, now, day }: { name: string; when: string; list: Span[]; now: Span; day: DayPanchang }) {
  const tr = useTr()
  const next = list.slice(list.indexOf(now) + 1)
  return (
    <div className="rounded-2xl border border-amber-100 bg-white/80 px-4 py-3.5">
      <p className="text-xs font-medium text-gray-600">
        {tr(name)} · {tr(when.toLowerCase())}
      </p>
      <p className="mt-1 text-lg font-semibold leading-snug tracking-tight text-gray-900">{tr(now.name)}</p>
      <p className="text-sm tabular-nums text-gray-700">{tr("until {end}", { end: clock(now.end, day) })}</p>
      {next.map((s) => (
        <p key={s.start} className="mt-1.5 text-sm text-gray-600">
          {tr("then {label}", { label: s.name })}
          <span className="tabular-nums">{tr(", until {end}", { end: clock(s.end, day) })}</span>
        </p>
      ))}
    </div>
  )
}

type Row = Span & { dot?: string; sub?: string; badge?: ReactNode }

function Times({ title, rows, day, now, columns }: { title: string; rows: Row[]; day: DayPanchang; now: number; columns?: boolean }) {
  const tr = useTr()
  return (
    <>
      <h3 className="mb-1 text-sm font-semibold text-gray-900">{tr(title)}</h3>
      <ul className={cn(columns ? "gap-x-8 @2xl:columns-2" : "", "text-sm")}>
        {rows.map((r) => {
          const on = running(r, now)
          return (
            <li key={r.name + r.start} aria-current={on ? "time" : undefined} className={cn("flex min-h-11 break-inside-avoid items-center gap-2.5 border-b border-amber-100/80 px-2 py-1.5", on && "rounded-lg border-transparent bg-amber-100/70")}>
              {r.badge ?? (r.dot && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.dot }} />)}
              <span className="min-w-0 flex-1 font-medium text-gray-900">
                {tr(r.name)}
                {r.sub && <span className="font-normal text-gray-600"> · {tr(r.sub)}</span>}
                {on && <span className="ml-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">{tr("Now")}</span>}
              </span>
              <span className="shrink-0 text-right tabular-nums text-gray-700">
                {tr(clock(r.start, day))} <span className="whitespace-nowrap">{tr("to {end}", { end: clock(r.end, day) })}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </>
  )
}
