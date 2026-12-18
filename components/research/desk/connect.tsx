"use client"

import { useState } from "react"
import Link from "next/link"
import { AreaField, Btn, Pill, Section, When } from "@/components/research/library/kit"
import { Trouble, useConnect } from "@/components/connect/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { AUDIENCES, CREDENTIAL_KINDS, CREDENTIAL_STATUS, KINDS, PROJECT_STATUS, projectHref, SYSTEMS, type Case, type DeskAppeal, type DeskCredential, type DeskProject } from "@/lib/connect/types"
import { personHref, REPORT_REASONS } from "@/lib/research/types"

const caseHref = (id: string) => `/admin/research/people/${id}`
const RED = "bg-red-50 text-red-900 ring-red-200"
const OWN = <p className="text-sm text-stone-600">This is yours, so someone else has to decide.</p>

export function CredentialCard({ credential: c }: { credential: DeskCredential }) {
  const { run, busy, error } = useConnect()
  const [note, setNote] = useState("")
  const decide = (p_status: "verified" | "declined" | "revoked") => void run("decideCredential", { p_id: c.id, p_status, p_note: note }, p_status)
  const open = c.status === "pending" || c.status === "verified"
  return (
    <article className={`${CARD} space-y-3 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-sm font-semibold text-amber-800">{CREDENTIAL_KINDS[c.kind]}</p><h2 className="font-semibold text-stone-900">{c.title}</h2><p className="text-sm text-stone-600">{[c.issuer, c.year].filter(Boolean).join(", ")}</p></div>
        <Pill>{CREDENTIAL_STATUS[c.status]}</Pill>
      </div>
      <p className="text-sm text-stone-700"><Link href={caseHref(c.person.id)} className={LINK}>{c.person.name}</Link>, <When at={c.createdAt} /></p>
      {c.evidence && <p className="whitespace-pre-line break-words rounded-xl bg-stone-50 p-3 text-sm text-stone-900">{c.evidence}</p>}
      {c.note && <p className="text-sm text-stone-700">Note: {c.note}</p>}
      {open && (c.own ? OWN : (
        <div className="space-y-3 border-t border-stone-200 pt-3">
          <AreaField label="Note to this person" value={note} onChange={setNote} maxLength={1000} rows={2} hint="Needed unless you confirm it. What they sent you is erased with the decision." />
          <Trouble error={error} />
          <div className="flex flex-wrap gap-2">
            {c.status === "pending" ? <><Btn busy={busy === "verified"} onClick={() => decide("verified")}>I checked it: confirm</Btn><Btn tone="danger" busy={busy === "declined"} onClick={() => decide("declined")}>Can&apos;t confirm</Btn></> : <Btn tone="danger" busy={busy === "revoked"} onClick={() => decide("revoked")}>Withdraw the check</Btn>}
          </div>
        </div>
      ))}
    </article>
  )
}

export function ProjectDecision({ project: p, canPublish, canEdit }: { project: DeskProject; canPublish: boolean; canEdit: boolean }) {
  const { run, busy, error } = useConnect()
  const [note, setNote] = useState("")
  const decide = (p_action: "approve" | "reject" | "remove") => void run("decideProject", { p_id: p.id, p_action, p_note: note }, p_action)
  const listed = ["open", "active", "completed", "closed"].includes(p.status)
  const buttons = [
    canPublish && p.status === "submitted" && <Btn key="a" busy={busy === "approve"} onClick={() => decide("approve")}>List it</Btn>,
    canEdit && p.status === "submitted" && <Btn key="r" tone="danger" busy={busy === "reject"} onClick={() => decide("reject")}>Send back</Btn>,
    canPublish && listed && <Btn key="d" tone="danger" busy={busy === "remove"} onClick={() => decide("remove")}>Take down</Btn>,
  ].filter(Boolean)
  return (
    <article className={`${CARD} space-y-3 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="font-semibold text-stone-900">{listed ? <Link href={projectHref(p.slug)} className={LINK}>{p.title}</Link> : p.title}</h2><p className="text-sm text-stone-600">{p.lead.slug ? <Link href={personHref(p.lead.slug)} className={LINK}>{p.lead.name}</Link> : p.lead.name}, <When at={p.updatedAt} /></p></div>
        <Pill>{PROJECT_STATUS[p.status]}</Pill>
      </div>
      <p className="whitespace-pre-line break-words text-sm text-stone-800">{p.summary}</p>
      <ul className="list-disc pl-5 text-sm text-stone-800">{p.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
      <p className="text-sm text-stone-700">Roles: {p.roles.map((r) => (r.about ? `${r.name} (${r.about})` : r.name)).join("; ") || "none"}</p>
      <p className="text-sm text-stone-700">Expertise: {[...p.systems.map((s) => SYSTEMS[s]), ...p.expertise].join(", ") || "none"}</p>
      {p.staffNote && <p className="text-sm text-stone-700">Earlier note: {p.staffNote}</p>}
      {buttons.length > 0 && (p.own ? OWN : <><AreaField label="Note to the lead" value={note} onChange={setNote} maxLength={1000} rows={2} hint="Needed to send back or take down" /><Trouble error={error} /><div className="flex flex-wrap gap-2">{buttons}</div></>)}
    </article>
  )
}

export function AppealCard({ appeal: a }: { appeal: DeskAppeal }) {
  const { run, busy, error } = useConnect()
  const [note, setNote] = useState("")
  const decide = (p_grant: boolean) => void run("decideAppeal", { p_id: a.id, p_grant, p_note: note }, String(p_grant))
  return (
    <article className={`${CARD} space-y-3 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-sm font-semibold text-amber-800">{a.kind === "suspension" ? "Suspended account" : "Restricted profile"}</p><h2 className="font-semibold text-stone-900"><Link href={caseHref(a.person.id)} className={LINK}>{a.person.name ?? "No name"}</Link></h2></div>
        <Pill>{{ open: "Open", granted: "Accepted", refused: "Turned down" }[a.status]}</Pill>
      </div>
      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-stone-900">{a.message}</p>
      <p className="text-sm text-stone-700">Decision by {a.by ?? "an unknown admin"}: {a.reason ?? "no reason was recorded"}</p>
      <p className="text-sm text-stone-600"><When at={a.createdAt} time /></p>
      {a.note && <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-900">{a.note}</p>}
      {a.status === "open" && (a.own ? OWN : (
        <div className="space-y-3 border-t border-stone-200 pt-3">
          <AreaField label="Your answer" value={note} onChange={setNote} maxLength={2000} rows={3} hint="The person reads this." />
          <Trouble error={error} />
          <div className="flex flex-wrap gap-2"><Btn busy={busy === "true"} onClick={() => decide(true)}>Accept and lift it</Btn><Btn tone="danger" busy={busy === "false"} onClick={() => decide(false)}>Keep the decision</Btn></div>
        </div>
      ))}
    </article>
  )
}

function Sanction({ person, kind, on, title, text }: { person: string; kind: "restriction" | "suspension"; on: boolean; title: string; text: string }) {
  const { run, busy, error } = useConnect()
  const [reason, setReason] = useState("")
  return (
    <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void run("restrict", { p_user: person, p_kind: kind, p_on: !on, p_reason: reason }))}>
      <div><h3 className="font-semibold text-stone-900">{title}</h3><p className="text-sm text-stone-600">{text}</p></div>
      {!on && <AreaField label="Reason" value={reason} onChange={setReason} required minLength={10} maxLength={1000} rows={2} hint="The person reads this, and can appeal." />}
      <Trouble error={error} />
      <Btn type="submit" tone={on ? "plain" : "danger"} busy={!!busy}>{on ? "Lift it" : kind === "suspension" ? "Suspend the account" : "Restrict the profile"}</Btn>
    </form>
  )
}

export function CaseFile({ person: c }: { person: Case }) {
  const about = [c.kind && KINDS[c.kind], c.affiliation, c.audience && `visible to: ${AUDIENCES[c.audience].toLowerCase()}`].filter(Boolean).join(", ")
  return (
    <>
      <Section title="Profile">
        <div className="space-y-2 text-sm text-stone-800">
          <div className="flex flex-wrap gap-2">{c.status !== "active" && <Pill tone={RED}>Account {c.status}</Pill>}{c.restricted && <Pill tone={RED}>Profile restricted</Pill>}</div>
          {about && <p>{about}</p>}
          {c.headline && <p className="font-medium">{c.headline}</p>}
          {c.biography && <p className="whitespace-pre-line break-words">{c.biography}</p>}
          {c.links.length > 0 && <ul>{c.links.map((l) => <li key={l.url} className="break-all">{l.label}: {l.url}</li>)}</ul>}
          {c.slug && <Link href={personHref(c.slug)} className={`${LINK} inline-block py-1`}>Public page</Link>}
          <p className="text-stone-600">Birth details, phone numbers and photos are never shown here. Opening this page was logged.</p>
        </div>
      </Section>
      <Section title="Reports about this person">
        {c.reports.length ? <ul className="divide-y divide-stone-200">{c.reports.map((r) => <li key={r.id} className="space-y-1 py-3 text-sm first:pt-0"><p className="font-semibold text-stone-900">{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason} ({r.status}), <When at={r.createdAt} /></p><p className="whitespace-pre-line break-words text-stone-800">{r.details}</p>{r.resolution && <p className="text-stone-600">Outcome: {r.resolution}</p>}</li>)}</ul> : <p className="text-sm text-stone-600">None</p>}
      </Section>
      <Section title="Earlier decisions">
        {c.sanctions.length ? <ul className="divide-y divide-stone-200">{c.sanctions.map((s, i) => <li key={i} className="py-3 text-sm first:pt-0"><p className="font-semibold text-stone-900">{s.kind === "suspension" ? "Suspended" : "Restricted"} <When at={s.createdAt} /> by {s.by ?? "a former admin"}{s.liftedAt && <>, lifted <When at={s.liftedAt} /></>}</p><p className="text-stone-800">{s.reason}</p></li>)}</ul> : <p className="text-sm text-stone-600">None</p>}
      </Section>
      {(c.canRestrict || c.canSuspend) && (
        <Section title="Limit this account">
          <div className="grid gap-8 md:grid-cols-2">
            {c.canRestrict && <Sanction person={c.id} kind="restriction" on={c.restricted} title="Professional profile" text="Hides the profile and stops submissions, requests and projects. The rest of the app keeps working." />}
            {c.canSuspend && <Sanction person={c.id} kind="suspension" on={c.status === "suspended"} title="Whole account" text="Stops everything that needs an account, except reading the reason and appealing." />}
          </div>
        </Section>
      )}
    </>
  )
}
