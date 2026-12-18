"use client"

import { useState } from "react"
import { AreaField, Btn, Problem, Section, SelectField, TextField, useChange } from "@/components/research/library/kit"
import { can, NOTICES, type ChangeInput, type DECISIONS, type Me, type Submission } from "@/lib/research/types"

type Decision = (typeof DECISIONS)[number]
/** The same steps as `research_decide` in the database, which has the last word. */
const ACTIONS: { action: Decision; text: string; needs: string; from: string[]; tone?: "plain" | "danger"; explain?: boolean; own?: boolean }[] = [
  { action: "screen", text: "Start screening", needs: "research.moderate", from: ["submitted"] },
  { action: "review", text: "Send to review", needs: "research.edit", from: ["submitted", "screening"] },
  { action: "approve", text: "Approve", needs: "research.publish", from: ["screening", "review"] },
  { action: "publish", text: "Publish", needs: "research.publish", from: ["approved"] },
  { action: "publish_version", text: "Publish the new version", needs: "research.publish", from: ["update"], own: true },
  { action: "revise", text: "Ask for changes", needs: "research.moderate", from: ["submitted", "screening", "review"], tone: "plain", explain: true },
  { action: "reopen", text: "Open again", needs: "research.edit", from: ["rejected"] },
  { action: "restore", text: "Put back online", needs: "research.publish", from: ["archived"] },
  { action: "reject", text: "Don't accept", needs: "research.edit", from: ["submitted", "screening", "review"], tone: "danger", explain: true },
  { action: "archive", text: "Archive", needs: "research.publish", from: ["published"], tone: "danger", explain: true },
  { action: "note", text: "Only save the note", needs: "research.moderate", from: ["submitted", "screening", "review", "revision", "approved", "published", "archived", "rejected", "withdrawn"], tone: "plain" },
]

export function DecisionPanel({ s, me, own, update }: { s: Submission; me: Me; own: boolean; update: boolean }) {
  const { run, busy, error, setError } = useChange()
  const [message, setMessage] = useState("")
  const [internal, setInternal] = useState("")
  const open = ACTIONS.filter((a) => can(me, a.needs) && (a.from.includes(s.status) || (update && a.from.includes("update"))) && (!own || a.own))
  const direct = can(me, "research.publish") && ["draft", "submitted", "screening", "review", "revision"].includes(s.status)
  const decide = async (action: Decision, explain?: boolean) => {
    if (explain && !message.trim()) return setError({ message: "Please write a message to the authors first." })
    if (action === "publish_direct" && !internal.trim()) return setError({ message: "Please write in the internal note why this paper skips the review." })
    if (action === "note" && !message.trim() && !internal.trim()) return setError({ message: "Please write a message or a note first." })
    if ((await run("decide", { p_id: s.id, p_action: action, p_message: message, p_internal: internal }, { key: action })).ok) {
      setMessage("")
      setInternal("")
    }
  }
  if (!open.length && !direct) return null
  return (
    <Section title="Decision">
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <AreaField label="Message to the authors" value={message} onChange={setMessage} maxLength={5000} rows={4} hint="Needed when you ask for changes, don't accept or archive" />
          <AreaField label="Internal note" value={internal} onChange={setInternal} maxLength={5000} rows={4} hint="Only staff can read this" />
        </div>
        <Problem error={error} />
        <div className="flex flex-wrap gap-2">
          {open.map((a, i) => <Btn key={a.action} tone={a.tone ?? (i ? "plain" : "primary")} busy={busy === a.action} disabled={!!busy} onClick={() => void decide(a.action, a.explain)}>{a.text}</Btn>)}
          {direct && <Btn tone="plain" busy={busy === "publish_direct"} disabled={!!busy} onClick={() => void decide("publish_direct")}>Publish without review</Btn>}
        </div>
      </div>
    </Section>
  )
}

export function AssignForm({ paper, reviewers }: { paper: string; reviewers: { id: string; name: string; expertise: string[]; open: number }[] }) {
  const { run, busy, error } = useChange()
  const [who, setWho] = useState("")
  const [due, setDue] = useState("")
  if (!reviewers.length) return <p className="mt-4 text-sm text-stone-600">Nobody has the reviewer role yet, apart from this paper&apos;s authors and you. A super admin can give it under People.</p>
  return (
    <form className="mt-5 space-y-3 border-t border-stone-200 pt-4" onSubmit={(e) => (e.preventDefault(), void run("assign", { p_paper: paper, p_reviewer: who, p_due: due || null }))}>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Reviewer" required value={who} onChange={setWho} options={[["", "Please choose"], ...reviewers.map((r): [string, string] => [r.id, `${r.name}${r.expertise.length ? ` (${r.expertise.slice(0, 2).join(", ")})` : ""}, ${r.open} open`])]} />
        <TextField label="Report due" type="date" value={due} onChange={setDue} min={new Date().toISOString().slice(0, 10)} />
      </div>
      <Problem error={error} />
      <Btn type="submit" tone="plain" busy={!!busy}>Invite</Btn>
    </form>
  )
}
export function RemoveReviewer({ id }: { id: string }) {
  const { run, busy, error } = useChange()
  return <div className="mt-3"><Btn tone="plain" busy={!!busy} onClick={() => void run("unassign", { p_review: id })}>Remove</Btn><Problem error={error} /></div>
}

export function ConsentRecord({ author: a, canRecord }: { author: Submission["authors"][number]; canRecord: boolean }) {
  const { run, busy, error } = useChange()
  const [note, setNote] = useState("")
  return (
    <div className="space-y-2">
      <p className="text-sm text-stone-800"><b>{a.name}</b>{a.email && `, ${a.email}`}: {a.consent === "declined" ? "doesn't agree" : "hasn't answered"}{a.consentNote && ` (${a.consentNote})`}</p>
      {canRecord && a.consent === "pending" && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => (e.preventDefault(), void run("recordConsent", { p_author: a.id, p_note: note }))}>
          <TextField label="Agreed in another way? Say how." value={note} onChange={setNote} required maxLength={500} className="min-w-48 flex-1" placeholder="Signed letter of 3 March, kept in…" />
          <Btn type="submit" tone="plain" busy={!!busy}>Record</Btn>
        </form>
      )}
      <Problem error={error} />
    </div>
  )
}

export function NoticeForm({ paper, canRetract }: { paper: string; canRetract: boolean }) {
  const { run, busy, error } = useChange()
  const [kind, setKind] = useState("correction")
  const [body, setBody] = useState("")
  return (
    <Section title="Add a notice">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if ((await run("notice", { p_paper: paper, p_kind: kind as ChangeInput<"notice">["p_kind"], p_body: body })).ok) setBody("") }}>
        <SelectField label="Kind" value={kind} onChange={setKind} options={Object.entries(NOTICES).filter(([k]) => canRetract || k !== "retraction")} className="max-w-xs" />
        <AreaField label="Text" value={body} onChange={setBody} required minLength={10} maxLength={4000} rows={4} hint="Shown above the paper for good. Notices can't be edited or removed." />
        {kind === "retraction" && <p className="text-sm text-red-900">The paper stays readable but is marked as retracted everywhere.</p>}
        <Problem error={error} />
        <Btn type="submit" tone={kind === "retraction" ? "danger" : "plain"} busy={!!busy}>Add notice</Btn>
      </form>
    </Section>
  )
}
