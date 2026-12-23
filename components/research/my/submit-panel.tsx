"use client"

import { useState } from "react"
import Link from "next/link"
import { AreaField, Btn, Check, Problem, Section, TextField, useChange } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { Tx, useTr } from "@/lib/i18n"
import { MISSING, type Submission } from "@/lib/research/types"

export function SubmitPanel({ s }: { s: Submission }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [d, setD] = useState({ original: false, rights: false, ethics: false })
  const [holder, setHolder] = useState(s.holder ?? "")
  const [message, setMessage] = useState("")
  const missing = s.missing.filter((m) => m !== "declarations")
  const agreed = s.declared || (d.original && d.rights && d.ethics && holder.trim().length > 1)
  const submit = async () => {
    if (!s.declared && !(await run("declare", { p_id: s.id, p: { original: true, rights: true, ethics: true, holder } }, { key: "submit", refresh: false })).ok) return
    await run("submit", { p_id: s.id, p_message: message })
  }
  return (
    <Section title={s.status === "revision" ? "Send the changes" : "Submit"}>
      <div className="space-y-4">
        {s.declared ? (
          <p className="text-sm text-stone-700">{tr("Your declarations are recorded.")}</p>
        ) : (
          <div>
            {/* What an author declares stays in English until a translation of it has been reviewed. */}
            <div lang="en">
            <Check checked={d.original} onChange={(original) => setD((p) => ({ ...p, original }))}>This is our own work, and every source is named. It isn&apos;t under review anywhere else.</Check>
            <Check checked={d.rights} onChange={(rights) => setD((p) => ({ ...p, rights }))}>We hold the rights to all text, tables and pictures, or have permission, and may publish them under the chosen licence.</Check>
            <Check checked={d.ethics} onChange={(ethics) => setD((p) => ({ ...p, ethics }))}>Birth details or stories of living people appear only with their consent or so that nobody can be recognised.</Check>
            </div>
            <TextField label="Who holds the copyright?" value={holder} onChange={setHolder} maxLength={200} className="mt-3 max-w-md" />
          </div>
        )}
        <AreaField label={s.status === "revision" ? "Answer to the editors and reviewers" : "Message to the editors (optional)"} value={message} onChange={setMessage} maxLength={5000} rows={4} />
        {missing.length > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">{tr("Still needed: {list}. Save your changes first if you have just added them.", { list: missing.map((m) => tr(MISSING[m] ?? m)).join(", ") })}</p>}
        <Problem error={error} />
        <Btn busy={!!busy} disabled={!agreed || missing.length > 0} onClick={() => void submit()}>{tr(s.status === "revision" ? "Submit again" : "Submit paper")}</Btn>
        <p className="text-xs text-stone-600"><Tx k="Submitting doesn't publish it. An editor screens every paper, and an administrator has to approve it. See the {link}." v={{ link: <Link href="/research/policies" className={LINK}>{tr("Editorial policies").toLowerCase()}</Link> }} /></p>
      </div>
    </Section>
  )
}

export function WithdrawPanel({ id }: { id: string }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [message, setMessage] = useState("")
  const [sure, setSure] = useState(false)
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-red-800">{tr("Withdraw this paper")}</summary>
      <div className="mt-3 max-w-xl space-y-3">
        <p className="text-stone-700">{tr("It stops being considered and can't be submitted again. Its record stays in your list.")}</p>
        <TextField label="Reason (optional)" value={message} onChange={setMessage} maxLength={1000} />
        <Check checked={sure} onChange={setSure}>{tr("Yes, withdraw it")}</Check>
        <Problem error={error} />
        <Btn tone="danger" busy={!!busy} disabled={!sure} onClick={() => void run("withdraw", { p_id: id, p_message: message })}>{tr("Withdraw")}</Btn>
      </div>
    </details>
  )
}
