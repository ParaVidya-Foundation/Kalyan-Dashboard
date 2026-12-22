"use client"

import { useState } from "react"
import Link from "next/link"
import { AreaField, Btn, Problem, TextField } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import { articleHref, type AdminAction, type DeskArticle } from "@/lib/blogs/types"
import { Dialog } from "../dialog"
import { History } from "../studio/history"
import { useRun } from "./run"

const LABEL: Record<AdminAction, string> = {
  start: "Start the review", approve: "Approve", publish: "Publish now", schedule: "Choose a date", revise: "Ask for changes", reject: "Don't accept", unpublish: "Take down", feature: "Feature", unfeature: "Stop featuring", archive: "Archive", unarchive: "Take out of the archive", delete: "Move to the trash", restore: "Restore",
}
/** These tell the author why. */
const REASON: AdminAction[] = ["revise", "reject", "unpublish", "archive", "delete"]
const STAFF = ["submitted", "review", "revision", "approved", "published", "unpublished"]

/** What can be done with this article right now. The database decides again. */
export function possible(a: DeskArticle): AdminAction[] {
  if (a.deleted) return ["restore"]
  const live = !!a.live && Date.parse(a.live.at) <= Date.now()
  const waiting = a.status === "submitted" || a.status === "review"
  const out: AdminAction[] = []
  if (waiting && !a.own) out.push("approve", "publish", ...(live ? [] : ["schedule" as const]), "revise", "reject", ...(a.status === "submitted" ? ["start" as const] : []))
  if (a.status === "approved" || a.status === "unpublished" || a.status === "scheduled" || (a.status === "published" && a.live?.version !== a.version)) out.push("publish", ...(live ? [] : ["schedule" as const]))
  if (live) out.push(a.featured ? "unfeature" : "feature", "unpublish")
  else if (a.status === "scheduled") out.push("unpublish")
  if (a.status === "archived") out.push("unarchive")
  else if (a.status !== "draft" || a.own) out.push("archive")
  return [...out, "delete"]
}

export function ReviewActions({ article: a }: { article: DeskArticle }) {
  const { run, busy, error, setError } = useRun()
  const [ask, setAsk] = useState<AdminAction | null>(null)
  const [text, setText] = useState("")
  const [at, setAt] = useState("")
  const [history, setHistory] = useState(false)
  const act = async (action: AdminAction) => {
    const result = await run("adminAct", { p_id: a.id, p_action: action, p_version: a.version, p_feedback: text || null, p_at: action === "schedule" && at ? new Date(at).toISOString() : null }, action)
    if (result.ok) {
      setAsk(null)
      setText("")
      setAt("")
    }
  }
  const needs = (action: AdminAction) => action === "schedule" || action === "approve" || (REASON.includes(action) && !a.own)
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {possible(a).map((x, i) => <Btn key={x} tone={["reject", "delete", "unpublish"].includes(x) ? "danger" : i ? "plain" : "primary"} busy={busy === x} disabled={!!busy} onClick={() => (setError(null), needs(x) || x === "delete" ? setAsk(x) : void act(x))}>{LABEL[x]}</Btn>)}
        {!a.deleted && STAFF.includes(a.status) && <Link href={`/admin/blogs/${a.id}/edit`} className={btn("plain")}>Edit the text</Link>}
        <Btn tone="plain" onClick={() => setHistory(true)}>Earlier versions</Btn>
        {a.live && Date.parse(a.live.at) <= Date.now() && <Link href={articleHref(a.live.slug)} className={btn("plain")}>See it as readers do</Link>}
      </div>
      {!ask && <Problem error={error} />}
      {ask && (
        <Dialog title={LABEL[ask]} onClose={() => setAsk(null)}>
          {ask === "schedule" && <TextField label="Date and time" hint="In your own time zone, within the next year." type="datetime-local" value={at} onChange={setAt} />}
          {ask === "approve" && <p className="text-sm text-stone-700">The author is told and can publish this version, now or on a date. Choose “Publish now” instead to put it online yourself.</p>}
          {ask !== "schedule" && !a.own && <AreaField label={REASON.includes(ask) ? "For the author: why, and what would help" : "For the author (optional)"} rows={5} maxLength={4000} value={text} onChange={setText} />}
          {ask === "delete" && a.own && <p className="text-sm text-stone-700">Readers can&apos;t open it any more. It can be restored.</p>}
          <Problem error={error} />
          <div className="flex justify-end gap-2"><Btn tone="plain" onClick={() => setAsk(null)}>Cancel</Btn><Btn busy={!!busy} disabled={(REASON.includes(ask) && !a.own && text.trim().length < 10) || (ask === "schedule" && !at)} onClick={() => void act(ask)}>{LABEL[ask]}</Btn></div>
        </Dialog>
      )}
      {history && <History id={a.id} onClose={() => setHistory(false)} />}
    </>
  )
}
