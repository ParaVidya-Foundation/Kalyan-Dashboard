"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { BadgeCheck } from "lucide-react"
import { AreaField, Btn, Pill, Section, SelectField, TextField, useSignIn, When } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { CREDITS, PROJECT_STATUS, projectHref, SYSTEMS, type Contact, type Credit, type MyProjects, type Project, type ProjectCard as Card, type ProjectInput, type ProjectStatus, type QueueItem } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { Choices, Rows, Trouble, useConnect } from "./kit"

const TONE: Partial<Record<ProjectStatus, string>> = { open: "bg-emerald-50 text-emerald-900 ring-emerald-200", active: "bg-sky-50 text-sky-900 ring-sky-200", submitted: "bg-amber-50 text-amber-900 ring-amber-300", rejected: "bg-red-50 text-red-900 ring-red-200", removed: "bg-red-50 text-red-900 ring-red-200" }
export function ProjectPill({ status }: { status: ProjectStatus }) {
  const tr = useTr()
  return <Pill tone={TONE[status]}>{tr(PROJECT_STATUS[status])}</Pill>
}

export function Lead({ lead }: { lead: Card["lead"] }) {
  const tr = useTr()
  return (
    <span className="relative z-10 inline-flex items-center gap-1">
      {lead.slug ? <Link href={personHref(lead.slug)} className={LINK}>{lead.name}</Link> : lead.name}
      {lead.identity && <span className="text-emerald-700"><BadgeCheck className="size-4" aria-hidden /><span className="sr-only">{tr("Identity checked")}</span></span>}
    </span>
  )
}

export function ProjectCard({ project: p }: { project: Card }) {
  const tr = useTr()
  return (
    <article className={`${CARD} relative flex h-full flex-col p-5 transition-colors focus-within:border-amber-600 hover:border-amber-500 sm:p-6`}>
      <div><ProjectPill status={p.status} /></div>
      <h3 className="mt-3 font-playfair text-xl font-semibold leading-snug text-stone-900"><Link href={projectHref(p.slug)} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">{p.title}</Link></h3>
      <p className="mt-1.5 text-sm text-stone-700"><Lead lead={p.lead} /></p>
      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-stone-600">{p.summary}</p>
      {p.roles.length > 0 && <p className="mt-auto pt-4 text-sm text-stone-800">{tr("Roles: {name}", { name: p.roles.map((r) => r.name).join(", ") })}</p>}
    </article>
  )
}

const words = (text: string) => [...new Set(text.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean))]
export function ProjectForm({ project }: { project: Project | null }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [p, setP] = useState<ProjectInput>(() => ({ title: project?.title ?? "", summary: project?.summary ?? "", objectives: [], expertise: [], systems: project?.systems ?? [], roles: project?.roles ?? [{ name: "", about: "" }] }))
  const [goals, setGoals] = useState(project?.objectives.join("\n") ?? "")
  const [expertise, setExpertise] = useState(project?.expertise.join(", ") ?? "")
  const set = (change: Partial<ProjectInput>) => setP({ ...p, ...change })
  const save = (p_submit: boolean) =>
    run("project", { p_id: project?.id ?? null, p_submit, p: { ...p, objectives: [...new Set(goals.split("\n").map((g) => g.trim()).filter(Boolean))], expertise: words(expertise), roles: p.roles.filter((r) => r.name || r.about) } }, String(p_submit), () => "/projects/mine")
  return (
    <form className="max-w-3xl space-y-6" onSubmit={(e: FormEvent) => (e.preventDefault(), void save(true))}>
      <Section title="Project">
        <div className="space-y-5">
          <TextField label="Title" value={p.title} onChange={(title) => set({ title })} required minLength={8} maxLength={160} />
          <AreaField label="Summary" value={p.summary} onChange={(summary) => set({ summary })} required minLength={20} maxLength={600} rows={4} />
          <AreaField label="Objectives" value={goals} onChange={setGoals} rows={4} hint={tr("One on each line, up to 8")} />
          <TextField label="Expertise needed" value={expertise} onChange={setExpertise} hint={tr("Up to 12, separated by commas")} />
          <Choices label="Astrology systems" options={SYSTEMS} value={p.systems} onChange={(systems) => set({ systems })} />
        </div>
      </Section>
      <Section title="Roles you are looking for">
        <Rows rows={p.roles} max={8} empty={{ name: "", about: "" }} add="Add a role" onChange={(roles) => set({ roles })}>
          {(row, change) => (
            <>
              <TextField label="Role" value={row.name} onChange={(name) => change({ name })} maxLength={80} className="w-full sm:w-52" />
              <TextField label="What this person does" value={row.about ?? ""} onChange={(about) => change({ about })} maxLength={300} className="min-w-48 flex-1" />
            </>
          )}
        </Rows>
      </Section>
      <p className="text-sm text-stone-600">{tr("Our team checks every project before it is listed. A changed project is checked again.")}</p>
      <Trouble error={error} />
      <div className="flex flex-wrap gap-3">
        <Btn type="submit" busy={busy === "true"}>{tr("Send for a check")}</Btn>
        <Btn tone="plain" busy={busy === "false"} onClick={() => void save(false)}>{tr("Save as draft")}</Btn>
      </div>
    </form>
  )
}

/** What a reader can do: show interest, apply for a role, answer an invitation, or step back. */
export function Join({ project: p, signedIn }: { project: Project; signedIn: boolean }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [role, setRole] = useState(p.roles[0]?.name ?? "")
  const [note, setNote] = useState("")
  const { ask, dialog } = useSignIn("Sign in to take part", "Only the project lead sees who applies.", projectHref(p.slug))
  const state = p.mine?.state
  if (p.own) return null
  const body =
    state === "invited" ? (
      <>
        <p className="text-sm text-stone-800">{tr("You are invited as: {name}", { name: p.mine!.role ?? "" })}</p>
        <div className="flex flex-wrap gap-2"><Btn busy={busy === "true"} onClick={() => void run("reply", { p_id: p.id, p_accept: true }, "true")}>{tr("Accept")}</Btn><Btn tone="plain" busy={busy === "false"} onClick={() => void run("reply", { p_id: p.id, p_accept: false }, "false")}>{tr("Decline")}</Btn></div>
      </>
    ) : state === "accepted" || state === "applied" || state === "interested" ? (
      <>
        <p className="text-sm text-stone-800">{state === "accepted" ? tr("You are a contributor.") : state === "applied" ? tr("The project lead has your application.") : tr("The project lead knows you are interested.")}</p>
        <Btn tone="plain" busy={!!busy} onClick={() => void run("leave", { p_id: p.id })}>{state === "accepted" ? tr("Leave the project") : tr("Take it back")}</Btn>
      </>
    ) : p.status === "open" ? (
      !signedIn ? (
        <Btn onClick={() => ask()}>{tr("Sign in to take part")}</Btn>
      ) : (
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), void run("apply", { p_id: p.id, p_role: role, p_note: note }))}>
          <SelectField label="Role" value={role} onChange={setRole} options={p.roles.map((r) => [r.name, r.name])} />
          <AreaField label="Why you would fit (optional)" value={note} onChange={setNote} maxLength={1000} rows={3} hint={tr("Only the project lead reads this.")} />
          <div className="flex flex-wrap gap-2"><Btn type="submit" busy={busy === "apply"}>{tr("Apply")}</Btn><Btn tone="plain" busy={busy === "interest"} onClick={() => void run("apply", { p_id: p.id, p_role: null, p_note: null }, "interest")}>{tr("I'm interested")}</Btn></div>
        </form>
      )
    ) : null
  if (!body) return null
  return <Section title="Take part"><div className="space-y-4">{body}<Trouble error={error} />{dialog}</div></Section>
}

function Applicant({ project: p, person: q }: { project: Project; person: QueueItem }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [credits, setCredits] = useState<Credit[]>(q.credits)
  const answer = (p_accept: boolean) => void run("contributor", { p_id: p.id, p_user: q.id, p_accept }, String(p_accept))
  const waiting = q.state === "applied" || q.state === "interested"
  return (
    <li className="space-y-3 py-4 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-stone-900">{q.slug ? <Link href={personHref(q.slug)} className={LINK}>{q.name}</Link> : q.name}</p>
          <p className="text-sm text-stone-600">{[q.role, q.headline].filter(Boolean).join(", ")}</p>
        </div>
        <Pill>{{ applied: tr("Applied"), interested: tr("Interested"), invited: tr("Invited"), accepted: tr("Contributor") }[q.state as "applied"] ?? q.state}</Pill>
      </div>
      {q.note && <p className="whitespace-pre-line break-words text-sm text-stone-800">{q.note}</p>}
      {q.state === "accepted" && (p.status === "active" || p.status === "completed") && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-amber-800">{tr("Credits")} ({q.credits.length ? (q.confirmed ? tr("confirmed") : tr("waiting for confirmation")) : tr("none yet")})</summary>
          <div className="space-y-3"><Choices label="What did they contribute?" options={CREDITS} value={credits} onChange={setCredits} /><Btn tone="plain" busy={busy === "credit"} onClick={() => void run("credit", { p_id: p.id, p_user: q.id, p_credits: credits })}>{tr("Save credits")}</Btn></div>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        {waiting && <Btn busy={busy === "true"} onClick={() => answer(true)}>{tr("Accept")}</Btn>}
        <Btn tone="plain" busy={busy === "false"} onClick={() => answer(false)}>{waiting ? tr("Decline") : q.state === "invited" ? tr("Take it back") : tr("Remove")}</Btn>
      </div>
      <Trouble error={error} />
    </li>
  )
}

const STEPS: Partial<Record<ProjectStatus, [ProjectStatus & ("open" | "active" | "completed" | "closed"), string][]>> = {
  open: [["active", "Start the work"], ["closed", "Close without a result"]],
  active: [["completed", "Mark as completed"], ["open", "Look for more people"], ["closed", "Close without a result"]],
}
/** The lead's side of a project page. */
export function Manage({ project: p, connections }: { project: Project; connections: Contact[] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const asked = new Set(p.queue?.map((q) => q.id))
  const free = connections.filter((c) => !asked.has(c.id))
  const [who, setWho] = useState("")
  const [role, setRole] = useState(p.roles[0]?.name ?? "")
  return (
    <>
      {STEPS[p.status] && <Section title="Status"><div className="flex flex-wrap gap-2">{STEPS[p.status]!.map(([s, label]) => <Btn key={s} tone={s === "closed" ? "danger" : "plain"} busy={busy === s} onClick={() => void run("projectStatus", { p_id: p.id, p_status: s }, s)}>{tr(label)}</Btn>)}</div></Section>}
      <Section title="People">
        {p.queue?.length ? <ul className="divide-y divide-stone-200">{p.queue.map((q) => <Applicant key={q.id} project={p} person={q} />)}</ul> : <p className="text-sm text-stone-600">{tr("Nobody yet")}</p>}
      </Section>
      {(p.status === "open" || p.status === "active") && (
        <Section title="Invite someone"><p className="mb-3 text-sm text-stone-600">{tr("You can invite people who follow you and whom you follow.")}</p>
          {free.length ? (
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => (e.preventDefault(), void run("invite", { p_id: p.id, p_user: who, p_role: role }))}>
              <SelectField label="Person" required value={who} onChange={setWho} className="min-w-48 flex-1" options={[["", tr("Please choose")], ...free.map((c): [string, string] => [c.id, c.name ?? ""])]} />
              <SelectField label="Role" value={role} onChange={setRole} className="min-w-48 flex-1" options={p.roles.map((r) => [r.name, r.name])} />
              <Btn type="submit" busy={busy === "invite"}>{tr("Invite")}</Btn>
            </form>
          ) : (
            <p className="text-sm text-stone-600">{tr("Nobody to invite yet.")}</p>
          )}
        </Section>
      )}
      <Trouble error={error} />
    </>
  )
}

export function Led({ project: p }: { project: MyProjects["led"][number] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const early = ["draft", "rejected", "submitted"].includes(p.status)
  return (
    <li className="space-y-2 py-4 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={projectHref(p.slug)} className={LINK}>{p.title}</Link>
          <p className="text-sm text-stone-600"><When at={p.updatedAt} />{p.waiting > 0 && `, ${p.waiting === 1 ? tr("1 person waiting") : tr("{n} people waiting", { n: p.waiting })}`}</p>
          {p.staffNote && <p className="mt-1 text-sm text-stone-800">{p.staffNote}</p>}
        </div>
        <ProjectPill status={p.status} />
      </div>
      {(early || p.status === "open") && (
        <div className="flex flex-wrap gap-2">
          {p.status !== "submitted" && <Link href={`${projectHref(p.slug)}/edit`} className={`${LINK} inline-flex min-h-11 items-center pr-3 text-sm`}>{tr("Edit")}</Link>}
          {early && <Btn tone="plain" busy={!!busy} onClick={() => void run("projectDelete", { p_id: p.id })}>{tr("Delete")}</Btn>}
        </div>
      )}
      <Trouble error={error} />
    </li>
  )
}

export function Joined({ project: p }: { project: MyProjects["joined"][number] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const says = { interested: tr("Interested"), applied: tr("Applied"), invited: tr("Invited"), accepted: tr("Contributor"), declined: tr("Not this time"), withdrawn: tr("Taken back"), removed: "" }[p.state]
  return (
    <li className="space-y-3 py-4 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><Link href={projectHref(p.slug)} className={LINK}>{p.title}</Link>{p.role && <p className="text-sm text-stone-600">{p.role}</p>}</div>
        <Pill>{says}</Pill>
      </div>
      {p.credits.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-4">
          <p className="min-w-48 flex-1 text-sm text-stone-800">{tr("Credited for: {names}", { names: p.credits.map((c) => tr(CREDITS[c])).join(", ") })}</p>
          <Btn tone={p.confirmed ? "plain" : "primary"} busy={!!busy} onClick={() => void run("confirmCredit", { p_id: p.id, p_on: !p.confirmed })}>{p.confirmed ? tr("Hide this credit") : tr("Yes, this is right")}</Btn>
        </div>
      )}
      <Trouble error={error} />
    </li>
  )
}
