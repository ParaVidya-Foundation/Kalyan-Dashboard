"use client"

import { useState } from "react"
import Link from "next/link"
import { Plus, Trash2 } from "lucide-react"
import { AreaField, Btn, Check, Problem, Section, TextField, useChange } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { useTr } from "@/lib/i18n"
import { personHref, type MyProfile } from "@/lib/research/types"

export const words = (text: string) => [...new Set(text.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean))]

export function ProfileForm({ profile }: { profile: MyProfile }) {
  const { slug, restricted: _restricted, identityVerified, affiliationVerified, ...start } = profile
  const tr = useTr()
  const [p, setP] = useState(start)
  const [expertise, setExpertise] = useState(start.expertise.join(", "))
  const [interests, setInterests] = useState(start.interests.join(", "))
  const [saved, setSaved] = useState(false)
  const { run, busy, error } = useChange()
  const set = (change: Partial<typeof p>) => (setP({ ...p, ...change }), setSaved(false))
  const save = async () => setSaved((await run("profile", { p: { ...p, expertise: words(expertise), interests: words(interests), links: p.links.filter((l) => l.url || l.label) } })).ok)
  return (
    <form className="space-y-6" onSubmit={(e) => (e.preventDefault(), void save())}>
      <Section title="About you">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Name" value={p.name} onChange={(name) => set({ name })} required maxLength={100} hint={identityVerified ? "Changing your name removes the identity mark until it is checked again." : undefined} />
          <TextField label="Headline" value={p.headline ?? ""} onChange={(headline) => set({ headline })} maxLength={160} hint="One line, such as your field or role" />
          <TextField label="Affiliation" value={p.affiliation ?? ""} onChange={(affiliation) => set({ affiliation })} maxLength={200} hint={affiliationVerified ? "Changing this removes the affiliation mark." : undefined} />
          <TextField label="Country" value={p.country ?? ""} onChange={(country) => set({ country })} maxLength={80} autoComplete="country-name" />
          <AreaField label="Biography" value={p.biography ?? ""} onChange={(biography) => set({ biography })} maxLength={4000} rows={6} className="sm:col-span-2" />
          <TextField label="Fields of expertise" value={expertise} onChange={(v) => (setExpertise(v), setSaved(false))} hint="Up to 12, separated by commas" />
          <TextField label="Research interests" value={interests} onChange={(v) => (setInterests(v), setSaved(false))} hint="Up to 12, separated by commas" />
          <TextField label="ORCID iD" value={p.orcid ?? ""} onChange={(orcid) => set({ orcid })} maxLength={60} placeholder="0000-0000-0000-0000" hint="Optional. Shown as you enter it; we check its form, not that it is yours." />
        </div>
      </Section>
      <Section title="Links">
        <div className="space-y-3">
          {p.links.map((l, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <TextField label="Label" value={l.label} maxLength={40} className="w-40" onChange={(label) => set({ links: p.links.map((x, j) => (j === i ? { ...x, label } : x)) })} />
              <TextField label="Web address" type="url" value={l.url} maxLength={500} placeholder="https://" className="min-w-48 flex-1" onChange={(url) => set({ links: p.links.map((x, j) => (j === i ? { ...x, url } : x)) })} />
              <Btn tone="plain" aria-label={l.label ? tr("Remove {name}", { name: l.label }) : tr("Remove link")} onClick={() => set({ links: p.links.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Btn>
            </div>
          ))}
          {p.links.length < 6 && <Btn tone="plain" onClick={() => set({ links: [...p.links, { label: "", url: "" }] })}><Plus aria-hidden />{tr("Add a link")}</Btn>}
        </div>
      </Section>
      <Section title="Privacy">
        <Check checked={p.isPublic} onChange={(isPublic) => set({ isPublic })}>{tr("Show my profile to everyone, and list me among the researchers. Your name on published papers is always visible.")}</Check>
        <Check checked={p.showMetrics} onChange={(showMetrics) => set({ showMetrics })}>{tr("Show how many readers and followers I have")}</Check>
        <Check checked={p.allowFollow} onChange={(allowFollow) => set({ allowFollow })}>{tr("Let people follow me")}</Check>
      </Section>
      <Problem error={error} />
      <div className="flex flex-wrap items-center gap-4">
        <Btn type="submit" busy={!!busy}>{tr("Save profile")}</Btn>
        {saved && <p role="status" className="text-sm text-emerald-800">{tr("Saved.")}</p>}
        <Link href={personHref(slug)} className={`${LINK} text-sm`}>{tr("See your profile")}</Link>
      </div>
    </form>
  )
}
