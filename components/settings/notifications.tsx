"use client"

import { useState } from "react"
import { PlaceSearch } from "@/components/astro/place-search"
import { INPUT } from "@/components/research/library/styles"
import { change } from "@/lib/connect/actions"
import { TOPICS, type Topic } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { saveNoticeSettings } from "@/lib/notices/actions"
import { CATEGORIES, DAILY_LIMITS, type Category, type NoticeCentre, type NoticeSettings } from "@/lib/notices/types"
import { LinkRow } from "./account"
import { entries, Group, PageTitle, Row, SelectRow, ToggleRow, useAutosave } from "./kit"

const CALENDAR: Category[] = ["panchang", "muhurta", "festivals", "vrats", "holidays", "rahu"]
const PERSONAL: Category[] = ["birthday", "dasha", "transits"]

export function NotificationSettings({ muted, centre }: { muted: Topic[] | null; centre: NoticeCentre | null }) {
  const { save, state } = useAutosave()
  const [off, setOff] = useState(muted ?? [])
  const set = (topic: Topic, on: boolean) => {
    const next = on ? off.filter((t) => t !== topic) : [...off, topic]
    setOff(next)
    void save(() => change("mute", { p_muted: next }), () => setOff(off))
  }
  return (
    <>
      <PageTitle title="Notifications">What Kalyan tells you about, and where.</PageTitle>
      {centre && <Notices centre={centre} />}
      <Group title="Research and people" desc="These appear under the bell at the top of every page." state={state}>
        {/* One at a time: the whole list is stored with each change. */}
        {muted ? entries(TOPICS).map(([k, label]) => <ToggleRow key={k} label={label} checked={!off.includes(k)} disabled={state.kind === "saving"} onChange={(on) => set(k, on)} />) : <Row label="Your choices can't be shown right now." desc="Please try again later." />}
        <Row label="Decisions about your papers, projects, checks and account" desc="These always arrive." />
        <LinkRow href="/notifications" label="Open your notifications" />
      </Group>
      <Group title="By email">
        <Row label="Account emails only" desc="Kalyan writes to you to confirm your address, reset your password or change your email. It sends no newsletters, reminders or offers." />
      </Group>
    </>
  )
}

function Notices({ centre }: { centre: NoticeCentre }) {
  const tr = useTr()
  const { save, state } = useAutosave()
  const [s, setS] = useState(centre.settings)
  const busy = state.kind === "saving"
  const put = (part: Partial<NoticeSettings>) => {
    const next = { ...s, ...part }
    setS(next)
    void save(() => saveNoticeSettings(next), () => setS(s))
  }
  const place = s.place ?? centre.birthPlace
  const rows = (list: Category[]) =>
    list.map((c) => <ToggleRow key={c} label={CATEGORIES[c].label} desc={CATEGORIES[c].desc} checked={!s.off.includes(c)} disabled={busy} onChange={(on) => put({ off: on ? s.off.filter((x) => x !== c) : [...s.off, c] })} />)
  return (
    <>
      <Group title="Place and time" desc="Sunrise, Tithis and good hours depend on the place." state={state}>
        <Row label="Your place" desc={place ? tr(s.place ? "{place}, {zone}" : "{place}, {zone}. This is your place of birth: choose where you live now, if it is another one.", { place: place.name, zone: place.timezone }) : "Choose where you live, so that calendar notices can be worked out."}>
          <div className="w-full sm:w-60"><PlaceSearch value={s.place} onChange={(p) => (p || s.place) && put({ place: p })} placeholder="Search for a city" /></div>
        </Row>
        <ToggleRow label="Daily summary" desc="Everything about the day in one notice. Without it you hear of festivals and special days only." checked={s.summary} disabled={busy} onChange={(summary) => put({ summary })} />
        <TimeRow label="Time of the daily notices" value={s.summaryTime} onChange={(summaryTime) => put({ summaryTime })} />
        <ToggleRow label="Quiet hours" desc="Nothing arrives in this time except your own reminders and messages about your account's security. The rest waits." checked={s.quiet} disabled={busy} onChange={(quiet) => put({ quiet })} />
        {s.quiet && <TimeRow label="Quiet from" value={s.quietFrom} onChange={(quietFrom) => put({ quietFrom })} />}
        {s.quiet && <TimeRow label="Quiet until" value={s.quietTo} onChange={(quietTo) => put({ quietTo })} />}
        <SelectRow label="At most" desc="The important ones come first. Your own reminders are not counted." value={String(s.dailyLimit)} disabled={busy} options={DAILY_LIMITS.map((n) => [String(n), tr("{n} a day", { n })])} onChange={(n) => put({ dailyLimit: Number(n) as NoticeSettings["dailyLimit"] })} translated={false} />
      </Group>
      <Group title="Calendar" desc="Times are calculated for your place. Which hours are good or to be avoided is tradition, and is marked as such.">{rows(CALENDAR)}</Group>
      <Group title="For you" desc={centre.birthPlace ? "Worked out from your own birth details. Only you see these." : "These need your birth details, which you can add on your profile."}>
        {rows(PERSONAL)}
        {!centre.birthPlace && <LinkRow href="/profile" label="Add your birth details" />}
      </Group>
      <Group title="Reminders"><LinkRow href="/notifications/reminders" label="Your reminders" desc={centre.reminders.length ? tr("{n} set", { n: centre.reminders.length }) : "Set one for any day, or for a good hour on the Muhurta page."} /></Group>
    </>
  )
}

/** Saved when the field is left, not with every digit. */
function TimeRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [now, setNow] = useState(value)
  const id = label.replaceAll(" ", "-").toLowerCase()
  return (
    <Row label={label} htmlFor={id} inline>
      <input id={id} type="time" value={now} onChange={(e) => setNow(e.target.value)} onBlur={() => (now ? now !== value && onChange(now) : setNow(value))} className={`${INPUT} min-h-11 w-36`} />
    </Row>
  )
}
