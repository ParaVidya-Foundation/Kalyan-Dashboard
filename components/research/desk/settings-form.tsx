"use client"

import { useState } from "react"
import { AreaField, Btn, Check, Problem, Section, TextField, useChange } from "@/components/research/library/kit"
import type { Policies, Settings } from "@/lib/research/types"

export function SettingsForm({ settings: { categories: _c, tags: _t, ...start }, scanner }: { settings: Settings; scanner: boolean }) {
  const { run, busy, error } = useChange()
  const [s, setS] = useState(start)
  const [saved, setSaved] = useState(false)
  const set = (change: Partial<typeof s>) => (setS({ ...s, ...change }), setSaved(false))
  const number = (key: "minReviewers" | "maxFileMb" | "maxPages", label: string, min: number, max: number) => <TextField label={label} type="number" required min={min} max={max} value={s[key]} onChange={(v) => set({ [key]: Number(v) })} />
  return (
    <Section title="Publication">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setSaved((await run("settings", { p: s })).ok) }}>
        <div>
          <Check checked={s.submissionsOpen} onChange={(submissionsOpen) => set({ submissionsOpen })}>Accept new papers</Check>
          <Check checked={s.requireStaffMfa} onChange={(requireStaffMfa) => set({ requireStaffMfa })}>Staff must use two-step sign-in. Turning this off lets a stolen password open the editorial desk.</Check>
          <Check checked={s.requireScan} disabled={!scanner && !s.requireScan} onChange={(requireScan) => set({ requireScan })}>Publish only PDFs that passed the malware scanner{!scanner && ". No scanner is connected, so this would stop all publishing (see docs/research-platform.md)"}</Check>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {number("minReviewers", "Reports needed for the peer-review mark", 2, 6)}
          {number("maxFileMb", "Largest PDF (MB)", 1, 50)}
          {number("maxPages", "Most pages", 1, 400)}
        </div>
        <Problem error={error} />
        <div className="flex items-center gap-4"><Btn type="submit" busy={!!busy}>Save settings</Btn>{saved && <p role="status" className="text-sm text-emerald-800">Saved.</p>}</div>
      </form>
    </Section>
  )
}

export function PolicyForm({ policy }: { policy: Policies["policies"][number] }) {
  const { run, busy, error } = useChange()
  const [p, setP] = useState({ slug: policy.slug, title: policy.title, body: policy.body })
  const [saved, setSaved] = useState(false)
  return (
    <Section title={`Policy: ${policy.title}`}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setSaved((await run("policy", { p })).ok) }}>
        <TextField label="Title" value={p.title} onChange={(title) => (setP({ ...p, title }), setSaved(false))} required maxLength={120} className="max-w-md" />
        <AreaField label="Text" value={p.body} onChange={(body) => (setP({ ...p, body }), setSaved(false))} required maxLength={20000} rows={8} hint="Markdown. Shown on /research/policies." />
        <Problem error={error} />
        <div className="flex items-center gap-4"><Btn type="submit" tone="plain" busy={!!busy}>Save policy</Btn>{saved && <p role="status" className="text-sm text-emerald-800">Saved.</p>}</div>
      </form>
    </Section>
  )
}
