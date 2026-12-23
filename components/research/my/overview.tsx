"use client"

import { useState } from "react"
import Link from "next/link"
import { Btn, Check, Problem, TextField, useChange, When } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { Tx, useTr } from "@/lib/i18n"
import { NOTES } from "@/lib/connect/types"
import type { Mine, Notification } from "@/lib/research/types"

export function JoinForm({ name: known = "" }: { name?: string }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [name, setName] = useState(known)
  const [accept, setAccept] = useState(false)
  return (
    <form className={`${CARD} max-w-xl space-y-4 p-6`} onSubmit={(e) => (e.preventDefault(), void run("join", { p_name: name, accept: true }))}>
      <h2 className="font-playfair text-2xl font-semibold text-stone-900">{tr("Become an author")}</h2>
      <p className="text-sm text-stone-700">{tr("You need an author name to submit papers and articles. Everyone can see your profile unless you change that in its privacy settings.")}</p>
      {!known && <TextField label="Name as it should appear on papers" value={name} onChange={setName} required minLength={2} maxLength={100} autoComplete="name" />}
      <Check checked={accept} onChange={setAccept}><Tx k="I've read the {link} and will follow them." v={{ link: <Link href="/research/policies" target="_blank" className={LINK}>{tr("Editorial policies").toLowerCase()}</Link> }} /></Check>
      <Problem error={error} />
      <Btn type="submit" busy={!!busy} disabled={!accept}>{tr("Continue")}</Btn>
    </form>
  )
}

export function ConsentCard({ consent: c }: { consent: Mine["consents"][number] }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [note, setNote] = useState("")
  const answer = (p_agree: boolean) => void run("consent", { p_author: c.id, p_agree, p_note: note }, { key: String(p_agree) })
  return (
    <div className="space-y-3 rounded-xl bg-stone-50 p-4">
      <p className="font-semibold text-stone-900">{c.title}</p>
      <p className="text-sm text-stone-700">{tr("Authors: {names}", { names: c.authors.map((a) => a.name).join(", ") })}</p>
      <details className="text-sm text-stone-700"><summary className="cursor-pointer py-2 font-medium">{tr("Abstract")}</summary><p className="whitespace-pre-line">{c.abstract}</p></details>
      {/* What an author agrees to stays in English until a translation of it has been reviewed. */}
      <p lang="en" className="text-sm text-stone-800">You are named as <b>{c.name}</b>{c.affiliation && `, ${c.affiliation}`}. Agreeing means you took part in this work and accept its publication here. It can&apos;t be published without your answer.</p>
      <TextField label="Note to the editors (optional)" value={note} onChange={setNote} maxLength={500} />
      <Problem error={error} />
      <div className="flex flex-wrap gap-2">
        <Btn busy={busy === "true"} onClick={() => answer(true)}>{tr("Yes, I am an author")}</Btn>
        <Btn tone="danger" busy={busy === "false"} onClick={() => answer(false)}>{tr("No, I don't agree")}</Btn>
      </div>
    </div>
  )
}

export function Notifications({ items, unread }: { items: Notification[]; unread: number }) {
  const tr = useTr()
  const { run, busy } = useChange()
  if (!items.length) return <p className="text-sm text-stone-600">{tr("Nothing yet. Decisions, review requests and new papers by people you follow appear here.")}</p>
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-stone-200">
        {items.map((n) => (
          <li key={n.id} className="flex items-baseline justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="text-sm text-stone-700">{!n.read && <span className="mr-2 inline-block size-2 rounded-full bg-amber-600" role="img" aria-label={tr("New")} />}{tr(NOTES[n.kind] ?? "Update")}</p>
              <Link href={n.href} className={LINK}>{n.title}</Link>
            </div>
            <span className="shrink-0 text-xs text-stone-600"><When at={n.createdAt} /></span>
          </li>
        ))}
      </ul>
      {unread > 0 && <Btn tone="plain" busy={!!busy} onClick={() => void run("notifications", { p_mark: true })}>{tr("Mark all as read")}</Btn>}
    </div>
  )
}

export function ClearHistory() {
  const tr = useTr()
  const { run, busy, error } = useChange()
  return <><Btn tone="plain" busy={!!busy} onClick={() => void run("clearHistory", { p_paper: null })}>{tr("Clear history")}</Btn><Problem error={error} /></>
}
