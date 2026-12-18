"use client"

import { useState } from "react"
import { AreaField, Btn, Pill, Section, SelectField, TextField } from "@/components/research/library/kit"
import { CREDENTIAL_KINDS, CREDENTIAL_STATUS, type Credential, type Me } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { MarkPills, Trouble, useConnect } from "./kit"

const EMPTY = { kind: "qualification" as Credential["kind"], title: "", issuer: "", year: "", evidence: "" }
export function Verification({ me }: { me: Me }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [f, setF] = useState(EMPTY)
  const p = me.profile!
  const set = (change: Partial<typeof f>) => setF({ ...f, ...change })
  const ofPlace = f.kind === "affiliation"
  return (
    <>
      <Section title="Your marks">
        <div className="flex flex-wrap gap-2"><MarkPills marks={p.marks} email />{!Object.values(p.marks).some(Boolean) && <p className="text-sm text-stone-600">{tr("None yet")}</p>}</div>
        <p className="mt-3 max-w-prose text-sm text-stone-600">{tr("A green mark means our team has checked it. Everything else on a profile is what the person says about themselves.")}</p>
      </Section>
      <Section title="Credentials">
        {me.credentials.length ? (
          <ul className="divide-y divide-stone-200">
            {me.credentials.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-900">{c.title}</p>
                  <p className="text-sm text-stone-600">{[tr(CREDENTIAL_KINDS[c.kind]), c.issuer, c.year].filter(Boolean).join(", ")}</p>
                  {c.note && <p className="mt-1 text-sm text-stone-800">{c.note}</p>}
                </div>
                <div className="flex items-center gap-2"><Pill tone={c.status === "verified" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : undefined}>{tr(CREDENTIAL_STATUS[c.status])}</Pill><Btn tone="plain" busy={busy === c.id} onClick={() => void run("removeCredential", { p_id: c.id }, c.id)}>{tr("Remove")}</Btn></div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-600">{tr("Nothing sent yet")}</p>
        )}
      </Section>
      <Section title="Ask for a check">
        <form className="max-w-xl space-y-4" onSubmit={(e) => (e.preventDefault(), void run("credential", { p: f }))}>
          <SelectField label="Kind" value={f.kind} onChange={(kind) => set({ kind: kind as Credential["kind"] })} options={Object.entries(CREDENTIAL_KINDS).map(([k, v]) => [k, tr(v)])} />
          {ofPlace ? (
            p.affiliation ? <p className="text-sm text-stone-800">{p.affiliation}</p> : <p className="text-sm text-amber-900">{tr("Add your main affiliation to your profile first.")}</p>
          ) : (
            <>
              <TextField label="Course or degree" value={f.title} onChange={(title) => set({ title })} required minLength={2} maxLength={200} />
              <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
                <TextField label="Institution" value={f.issuer} onChange={(issuer) => set({ issuer })} maxLength={200} />
                <TextField label="Year" value={f.year} onChange={(year) => set({ year })} maxLength={4} inputMode="numeric" />
              </div>
            </>
          )}
          <AreaField label="Where can we check this?" value={f.evidence} onChange={(evidence) => set({ evidence })} required minLength={10} maxLength={1000} rows={3} hint={tr("A public register, a staff page or a contact. Only our team reads this, and it is erased once decided. Don't enter ID numbers.")} />
          <Trouble error={error} />
          <Btn type="submit" busy={busy === "credential"} disabled={ofPlace && !p.affiliation}>{tr("Send")}</Btn>
        </form>
      </Section>
    </>
  )
}
