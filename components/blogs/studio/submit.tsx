"use client"

import { useState } from "react"
import { Check, Circle } from "lucide-react"
import { AreaField, Btn, Problem, TextField } from "@/components/research/library/kit"
import { change } from "@/lib/blogs/actions"
import type { DeskName } from "@/lib/blogs/desks"
import type { State } from "@/lib/blogs/types"
import { Dialog } from "../dialog"
import type { Meta } from "./settings"

/** The last step: what is still needed, then "send for review", "publish now" or a date. */
export function Submit({ meta, words, missingAlt, id, version, direct, approved, live, desk = "blog", onClose, onDone }: {
  desk?: DeskName; meta: Meta; words: number; missingAlt: number; id: string; version: () => number; direct: boolean; approved: boolean; live: boolean; onClose: () => void; onDone: (state: State) => void
}) {
  const publish = direct || approved
  const [note, setNote] = useState("")
  const [later, setLater] = useState(false)
  const [at, setAt] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string } | null>(null)
  const needed: [boolean, string][] = [[meta.title.trim().length >= 5, "A title of at least 5 characters"], [words >= 50, `At least 50 words (now ${words})`], [!!meta.category, "A category"]]
  const good: [boolean, string][] = [[!!meta.cover, "A cover picture"], [!!meta.excerpt, "A summary"], [meta.tags.length > 0, "At least one tag"], [missingAlt === 0, missingAlt ? `Descriptions for ${missingAlt} picture${missingAlt > 1 ? "s" : ""}` : "Descriptions for the pictures"]]
  const ready = needed.every(([ok]) => ok)
  const send = async () => {
    setBusy(true)
    setError(null)
    const result = await change(desk === "ai" ? "aiSubmit" : "submit", { p_id: id, p_version: version(), p_at: publish && later && at ? new Date(at).toISOString() : null, p_summary: note || null }).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Please try again." }))
    setBusy(false)
    if (result.ok) onDone(result.data as State)
    else setError(result)
  }
  const list = (rows: [boolean, string][]) => <ul className="mt-2 space-y-1.5 text-sm">{rows.map(([ok, text]) => <li key={text} className={ok ? "flex gap-2 text-stone-600" : "flex gap-2 font-medium text-stone-900"}>{ok ? <Check className="size-5 text-emerald-700" aria-label="Done:" /> : <Circle className="size-5 text-stone-400" aria-label="Missing:" />}{text}</li>)}</ul>
  return (
    <Dialog title={publish ? (live ? "Publish the changes" : "Publish") : "Send for review"} onClose={onClose}>
      <div><h3 className="text-sm font-semibold text-stone-900">Needed</h3>{list(needed)}</div>
      {good.some(([ok]) => !ok) && <div><h3 className="text-sm font-semibold text-stone-900">Helps readers find and understand it</h3>{list(good.filter(([ok]) => !ok))}</div>}
      {publish ? (
        !live && (
          <fieldset className="space-y-2 text-sm">
            <legend className="sr-only">When</legend>
            <label className="flex min-h-9 items-center gap-2"><input type="radio" name="when" className="size-4 accent-amber-700" checked={!later} onChange={() => setLater(false)} />Now</label>
            <label className="flex min-h-9 items-center gap-2"><input type="radio" name="when" className="size-4 accent-amber-700" checked={later} onChange={() => setLater(true)} />On a later date</label>
            {later && <TextField label="Date and time" hint="In your own time zone, within the next year." type="datetime-local" value={at} onChange={setAt} />}
          </fieldset>
        )
      ) : (
        <p className="text-sm text-stone-700">An editor reads the article before readers can see it. You can&apos;t change it while it waits, but you can take it back at any time. You will be told in your notifications.</p>
      )}
      <AreaField label={publish ? "What changed (optional)" : "Note for the editors (optional)"} rows={2} maxLength={300} value={note} onChange={setNote} />
      <Problem error={error} />
      <div className="flex justify-end"><Btn busy={busy} disabled={!ready || (publish && later && !at)} onClick={() => void send()}>{publish ? (later && !live ? "Set the date" : "Publish") : "Send for review"}</Btn></div>
    </Dialog>
  )
}
