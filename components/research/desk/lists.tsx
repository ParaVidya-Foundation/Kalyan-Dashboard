"use client"

import { useState } from "react"
import Link from "next/link"
import { AreaField, Btn, Check, Pill, Problem, SelectField, StatusPill, TextField, useChange, When } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { projectHref } from "@/lib/connect/types"
import { paperHref, personHref, REPORT_REASONS, STAFF_ROLES, type ChangeInput, type DeskPerson, type DeskPost, type DeskReport, type Term } from "@/lib/research/types"

export function PostDecision({ post: p, canPublish, canEdit }: { post: DeskPost; canPublish: boolean; canEdit: boolean }) {
  const { run, busy, error } = useChange()
  const [note, setNote] = useState("")
  const decide = (p_action: "publish" | "reject" | "archive") => void run("decidePost", { p_id: p.id, p_action, p_note: note }, { key: p_action })
  const buttons = [
    canPublish && (p.status === "submitted" || p.status === "archived") && <Btn key="p" busy={busy === "publish"} onClick={() => decide("publish")}>Publish</Btn>,
    canEdit && p.status === "submitted" && <Btn key="r" tone="danger" busy={busy === "reject"} onClick={() => decide("reject")}>Send back</Btn>,
    canPublish && p.status === "published" && <Btn key="a" tone="danger" busy={busy === "archive"} onClick={() => decide("archive")}>Take down</Btn>,
  ].filter(Boolean)
  return (
    <article className={`${CARD} space-y-3 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-stone-900">{p.status === "published" ? <Link href={`/research/posts/${p.slug}`} className={LINK}>{p.title}</Link> : p.title}</h2>
          <p className="text-sm text-stone-600">{p.author}, <When at={p.updatedAt} /></p>
        </div>
        <StatusPill status={p.status} />
      </div>
      <p className="text-sm text-stone-800">{p.summary}</p>
      {p.status !== "published" && <Link href={`/admin/research/articles/${p.id}`} className={`${LINK} inline-block text-sm`}>Read the article</Link>}
      {buttons.length > 0 && <><TextField label="Note to the author" value={note} onChange={setNote} maxLength={1000} hint="Needed to send back or take down" /><Problem error={error} /><div className="flex flex-wrap gap-2">{buttons}</div></>}
    </article>
  )
}

export function ReportCard({ report: r }: { report: DeskReport }) {
  const { run, busy, error } = useChange()
  const [status, setStatus] = useState<string>(r.status)
  const [resolution, setResolution] = useState(r.resolution ?? "")
  const href = r.slug && (r.targetType === "paper" ? paperHref(r.slug) : r.targetType === "post" ? `/research/posts/${r.slug}` : r.targetType === "project" ? projectHref(r.slug) : personHref(r.slug))
  return (
    <article className={`${CARD} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-sm font-semibold text-amber-800">{REPORT_REASONS[r.reason]}</p><h2 className="font-semibold text-stone-900">{href ? <Link href={href} className={LINK}>{r.title}</Link> : "No longer there"}</h2>{r.targetType === "researcher" && <Link href={`/admin/research/people/${r.targetId}`} className={`${LINK} text-sm`}>Open the case</Link>}</div>
        <Pill>{{ open: "Open", investigating: "Being looked at", resolved: "Resolved", dismissed: "Dismissed" }[r.status]}</Pill>
      </div>
      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-stone-800">{r.details}</p>
      <p className="text-sm text-stone-600">{r.reporter ?? r.contactName ?? "No name"}{r.contactEmail && <>, <a className={LINK} href={`mailto:${encodeURIComponent(r.contactEmail)}`}>{r.contactEmail}</a></>}, <When at={r.createdAt} time /></p>
      <form className="space-y-3 border-t border-stone-200 pt-4" onSubmit={(e) => (e.preventDefault(), void run("handleReport", { p_id: r.id, p_status: status as ChangeInput<"handleReport">["p_status"], p_resolution: resolution }))}>
        <SelectField label="Status" value={status} onChange={setStatus} options={[["open", "Open"], ["investigating", "Being looked at"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]]} className="max-w-xs" />
        <AreaField label="What was decided, and why" value={resolution} onChange={setResolution} maxLength={2000} rows={2} hint="Needed to resolve or dismiss" />
        <Problem error={error} />
        <Btn type="submit" tone="plain" busy={!!busy}>Save</Btn>
      </form>
    </article>
  )
}

const ROLE_TEXT: Record<string, string> = { author: "Author", reviewer: "Reviewer", moderator: "Moderator", editor: "Editor", admin: "Admin", super_admin: "Super admin", astrologer: "Astrologer" }
export function PersonRow({ person: p, self, canGrant }: { person: DeskPerson; self: boolean; canGrant: boolean }) {
  const { run, busy, error } = useChange()
  const set = (p_what: "identity" | "affiliation", p_on: boolean) => void run("person", { p_user: p.id, p_what, p_on }, { key: p_what })
  return (
    <article className={`${CARD} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-stone-900">{p.slug ? <Link href={personHref(p.slug)} className={LINK}>{p.name}</Link> : p.name ?? "No name"}</h2>
          <p className="break-words text-sm text-stone-600">{[p.email, p.affiliation, p.orcid && `ORCID ${p.orcid}`, `${p.papers} ${p.papers === 1 ? "paper" : "papers"}`].filter(Boolean).join(", ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">{p.status !== "active" && <Pill tone="bg-red-50 text-red-900 ring-red-200">Account {p.status}</Pill>}{p.restricted && <Pill tone="bg-red-50 text-red-900 ring-red-200">Restricted</Pill>}{p.roles.map((r) => <Pill key={r}>{ROLE_TEXT[r] ?? r}</Pill>)}</div>
      </div>
      {!self && <Link href={`/admin/research/people/${p.id}`} className={`${LINK} inline-block text-sm`}>Reports and restrictions</Link>}
      {!self && (
        <div className="grid gap-x-8 border-t border-stone-200 pt-3 sm:grid-cols-2">
          {p.researcher && (
            <fieldset disabled={!!busy}>
              <legend className="pt-2 text-sm font-semibold text-stone-900">Researcher</legend>
              <Check checked={p.identityVerified} onChange={(on) => set("identity", on)}>Identity checked</Check>
              <Check checked={p.affiliationVerified} onChange={(on) => set("affiliation", on)}>Affiliation checked</Check>
            </fieldset>
          )}
          {canGrant && !p.roles.includes("super_admin") && (
            <fieldset disabled={!!busy}>
              <legend className="pt-2 text-sm font-semibold text-stone-900">Roles</legend>
              {STAFF_ROLES.map((r) => <Check key={r} checked={p.roles.includes(r)} onChange={(on) => void run("role", { p_user: p.id, p_role: r, p_on: on }, { key: r })}>{ROLE_TEXT[r]}</Check>)}
            </fieldset>
          )}
        </div>
      )}
      <Problem error={error} />
    </article>
  )
}

export function TermForm({ kind, term }: { kind: "category" | "tag"; term?: Term }) {
  const { run, busy, error } = useChange()
  const empty = { slug: "", name: "", description: "", position: 100, active: true }
  const [t, setT] = useState({ ...empty, ...term, description: term?.description ?? "" })
  const save = async () => {
    const slug = t.slug || t.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    const p = { slug, name: t.name, active: t.active, ...(kind === "category" ? { description: t.description, position: Number(t.position) || 0 } : {}) }
    if ((await run("term", { p_kind: kind, p })).ok && !term) setT(empty)
  }
  return (
    <form className="space-y-2 py-3" onSubmit={(e) => (e.preventDefault(), void save())}>
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Name" value={t.name} onChange={(name) => setT({ ...t, name })} required minLength={2} maxLength={60} className="w-48" />
        {kind === "category" && <TextField label="Description" value={t.description} onChange={(description) => setT({ ...t, description })} maxLength={400} className="min-w-56 flex-1" />}
        {kind === "category" && <TextField label="Order" type="number" min={0} max={9999} value={t.position} onChange={(v) => setT({ ...t, position: Number(v) })} className="w-20" />}
        <Check checked={t.active} onChange={(active) => setT({ ...t, active })}>In use</Check>
        <Btn type="submit" tone="plain" busy={!!busy}>{term ? "Save" : "Add"}</Btn>
      </div>
      <Problem error={error} />
    </form>
  )
}
