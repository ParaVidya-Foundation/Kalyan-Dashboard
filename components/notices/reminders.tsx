"use client"

import { useEffect, useId, useState, type FormEvent } from "react"
import { BellPlus, Check, Clock, Trash2 } from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/components/auth/auth-provider"
import { Trouble, useConnect } from "@/components/connect/kit"
import { Btn, Empty } from "@/components/research/library/kit"
import { CARD, INPUT } from "@/components/research/library/styles"
import { dateTime, useTr } from "@/lib/i18n"
import { deleteReminder, saveReminder } from "@/lib/notices/actions"
import { LEADS, MAX_REMINDERS, REPEATS, type Reminder, type Repeat } from "@/lib/notices/types"

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
/** The date and the time of a moment at a place, as the form fields write them. */
const localParts = (at: string, timeZone: string) => {
  const [date, time] = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(at)).split(" ")
  return { date, time }
}

export function Reminders({ items, zone }: { items: Reminder[]; zone: string | null }) {
  const tr = useTr()
  const id = useId()
  const { act, busy, error } = useConnect()
  const blank = { title: "", date: "", time: "", lead: "0", repeat: "none" as Repeat }
  const [form, setForm] = useState(blank)
  // The clock of the device decides. Known in the browser only.
  const [here, setHere] = useState(zone ?? "UTC")
  useEffect(() => setHere(deviceZone() || zone || "UTC"), [zone])
  const set = (part: Partial<typeof form>) => setForm((f) => ({ ...f, ...part }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const { ok } = await act("add", () => saveReminder({ ...form, lead: Number(form.lead) as 0, timezone: here, kind: "reminder", until: null }))
    // Unless the next one is being written already.
    if (ok) setForm((f) => (f === form ? blank : f))
  }
  const field = "grid gap-1.5 text-sm font-medium text-stone-900"
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <form onSubmit={submit} className={`${CARD} grid gap-4 p-4 sm:p-6`}>
        <h2 className="text-base font-semibold text-stone-950">{tr("New reminder")}</h2>
        <label className={field} htmlFor={`${id}-t`}>{tr("Remind me of")}<input id={`${id}-t`} required maxLength={120} value={form.title} onChange={(e) => set({ title: e.target.value })} className={`${INPUT} min-h-11`} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={field} htmlFor={`${id}-d`}>{tr("Date")}<input id={`${id}-d`} type="date" required value={form.date} onChange={(e) => set({ date: e.target.value })} className={`${INPUT} min-h-11`} /></label>
          <label className={field} htmlFor={`${id}-c`}>{tr("Time")}<input id={`${id}-c`} type="time" required value={form.time} onChange={(e) => set({ time: e.target.value })} className={`${INPUT} min-h-11`} /></label>
        </div>
        <label className={field} htmlFor={`${id}-l`}>{tr("Tell me")}
          <select id={`${id}-l`} value={form.lead} onChange={(e) => set({ lead: e.target.value })} className={`${INPUT} min-h-11`}>{Object.entries(LEADS).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}</select>
        </label>
        <label className={field} htmlFor={`${id}-r`}>{tr("Repeat")}
          <select id={`${id}-r`} value={form.repeat} onChange={(e) => set({ repeat: e.target.value as Repeat })} className={`${INPUT} min-h-11`}>{Object.entries(REPEATS).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}</select>
        </label>
        <p className="text-xs text-stone-600">{tr("Time zone")}: {here}</p>
        <Trouble error={error} />
        <Btn type="submit" busy={busy === "add"} disabled={items.length >= MAX_REMINDERS}>{tr("Add reminder")}</Btn>
      </form>
      {items.length ? (
        <ul className={`${CARD} divide-y divide-stone-200 overflow-hidden`}>
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <Clock className="size-4 shrink-0 text-amber-700" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-stone-900">{r.title}</p>
                <p className="text-xs text-stone-600">
                  {dateTime("en-GB", { timeZone: r.timezone, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(r.at))} · {r.timezone}
                </p>
                <p className="text-xs text-stone-600">{tr(REPEATS[r.repeat])} · {tr(LEADS[r.lead as keyof typeof LEADS])}</p>
              </div>
              <Btn tone="plain" className="size-11 min-h-11 px-0" aria-label={tr("Delete reminder: {name}", { name: r.title })} busy={busy === r.id} onClick={() => void act(r.id, () => deleteReminder(r.id))}><Trash2 aria-hidden /></Btn>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No reminders yet"><Link href="/muhurta" className="font-medium text-amber-800 underline-offset-4 hover:underline">{tr("You can also be reminded of a good hour on the Muhurta page.")}</Link></Empty>
      )}
    </div>
  )
}

/** One press on a good hour of the Muhurta page: ten minutes before it begins. */
export function RemindMe({ start, end, timezone, title }: { start: string; end: string; timezone: string; title: string }) {
  const tr = useTr()
  const signedIn = useAuth().status === "signed-in"
  const { act, busy, error } = useConnect()
  const [done, setDone] = useState(false)
  if (!signedIn) return null
  const remind = async () => {
    const r = await act("remind", () => saveReminder({ title, ...localParts(start, timezone), timezone, lead: 10, repeat: "none", kind: "muhurta", until: new Date(end).toISOString() }), "nothing")
    if (r.ok) setDone(true)
  }
  return (
    <>
      {done ? (
        <Link href="/notifications/reminders" role="status" className="ml-auto inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-emerald-800 underline-offset-4 hover:underline"><Check className="size-4" aria-hidden />{tr("Reminder set, 10 minutes before")}</Link>
      ) : (
        <button type="button" disabled={!!busy} onClick={() => void remind()} className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-amber-200 px-3 text-sm font-medium text-amber-900 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-amber-600 disabled:opacity-60"><BellPlus className="size-4" aria-hidden />{tr("Remind me")}</button>
      )}
      <Trouble error={error} />
    </>
  )
}
