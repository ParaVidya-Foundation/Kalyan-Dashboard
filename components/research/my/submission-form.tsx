"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { AreaField, Btn, Check, Problem, Section, SelectField, TextField, useChange } from "@/components/research/library/kit"
import { useTr } from "@/lib/i18n"
import { LICENCES, METHOD_FIELDS, RESEARCH_TYPES, type Draft, type Facets, type MethodField, type MyProfile, type Submission } from "@/lib/research/types"
import { words } from "./profile-form"

const LANGUAGES: [string, string][] = [["en", "English"], ["hi", "Hindi"], ["sa", "Sanskrit"], ["bn", "Bengali"], ["mr", "Marathi"], ["ta", "Tamil"], ["te", "Telugu"], ["gu", "Gujarati"], ["kn", "Kannada"], ["ml", "Malayalam"]]

export function SubmissionForm({ submission: s, facets, me }: { submission: Submission | null; facets: Facets; me: MyProfile }) {
  const tr = useTr()
  const router = useRouter()
  const { run, busy, error } = useChange()
  const [d, setD] = useState<Draft>(() =>
    s
      ? { title: s.title, abstract: s.abstract, keywords: s.keywords, type: s.type, categories: s.categories, tags: s.tags, language: s.language, licence: s.licence, methodology: s.methodology, references: s.references, funding: s.funding, competingInterests: s.competingInterests, aiUsed: s.aiUsed, aiStatement: s.aiStatement, authors: s.authors.map(({ consent: _c, consentNote: _n, ...a }) => a) }
      : { title: "", abstract: "", keywords: [], type: null, categories: [], tags: [], language: "en", licence: null, methodology: {}, references: [], aiUsed: null, authors: [{ me: true, name: me.name, affiliation: me.affiliation, orcid: me.orcid, corresponding: true }] },
  )
  const [keywords, setKeywords] = useState(d.keywords.join(", "))
  const [references, setReferences] = useState(() => d.references.map((r) => [r.text, r.doi || r.url].filter(Boolean).join(" | ")).join("\n"))
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const set = (change: Partial<Draft>) => (setD({ ...d, ...change }), setDirty(true), setSaved(false))
  const author = (i: number, change: Partial<Draft["authors"][number]>) => set({ authors: d.authors.map((a, j) => (j === i ? { ...a, ...change } : a)) })
  const toggle = (list: string[], slug: string, on: boolean) => (on ? [...list, slug] : list.filter((x) => x !== slug))

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const save = async () => {
    // One reference per line; an address or DOI after a bar.
    const list = references.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
      const bar = line.lastIndexOf("|")
      const [text, link] = bar > 0 ? [line.slice(0, bar).trim(), line.slice(bar + 1).trim()] : [line, ""]
      const doi = /^(10\.|doi:|https?:\/\/(dx\.)?doi\.org\/)/i.test(link)
      return { text, doi: doi ? link : null, url: doi ? null : link }
    })
    const result = await run("draft", { p_id: s?.id ?? null, p: { ...d, keywords: words(keywords), references: list } })
    if (!result.ok) return
    setDirty(false)
    setSaved(true)
    if (!s) router.replace(`/research/my/submissions/${result.data}`)
  }

  return (
    <form className="space-y-6" onSubmit={(e) => (e.preventDefault(), void save())}>
      <Section title="Paper">
        <div className="space-y-5">
          <TextField label="Title" value={d.title} onChange={(title) => set({ title })} required maxLength={300} />
          <AreaField label="Abstract" value={d.abstract} onChange={(abstract) => set({ abstract })} maxLength={5000} rows={8} hint={tr("{n} of 5,000 characters, at least 100", { n: d.abstract.trim().length })} />
          <TextField label="Keywords" value={keywords} onChange={(v) => (setKeywords(v), setDirty(true), setSaved(false))} hint="3 to 12, separated by commas" />
          <div className="grid gap-5 sm:grid-cols-3">
            <SelectField label="Type of research" value={d.type ?? ""} onChange={(v) => set({ type: (v || null) as Draft["type"] })} options={[["", tr("Please choose")], ...Object.entries(RESEARCH_TYPES).map(([k, text]): [string, string] => [k, tr(text)])]} />
            <SelectField label="Language" value={d.language} onChange={(language) => set({ language })} options={LANGUAGES.map(([k, text]) => [k, tr(text)])} />
            <SelectField label="Licence" value={d.licence ?? ""} onChange={(v) => set({ licence: (v || null) as Draft["licence"] })} options={[["", tr("Please choose")], ...Object.entries(LICENCES).map(([k, l]): [string, string] => [k, tr(l.name)])]} hint={d.licence ? LICENCES[d.licence].text : "What readers may do with it"} />
          </div>
          <fieldset><legend className="text-sm font-medium text-stone-800">{tr("Subjects (up to 4)")}</legend><div className="mt-2 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">{facets.categories.map((c) => <Check key={c.slug} checked={d.categories.includes(c.slug)} disabled={d.categories.length >= 4 && !d.categories.includes(c.slug)} onChange={(on) => set({ categories: toggle(d.categories, c.slug, on) })}>{tr(c.name)}</Check>)}</div></fieldset>
          {facets.tags.length > 0 && <fieldset><legend className="text-sm font-medium text-stone-800">{tr("Tags (up to 10)")}</legend><div className="mt-2 grid gap-x-6 sm:grid-cols-3">{facets.tags.map((t) => <Check key={t.slug} checked={d.tags.includes(t.slug)} disabled={d.tags.length >= 10 && !d.tags.includes(t.slug)} onChange={(on) => set({ tags: toggle(d.tags, t.slug, on) })}>{tr(t.name)}</Check>)}</div></fieldset>}
        </div>
      </Section>

      <Section title="Authors">
        <p className="mb-4 text-sm text-stone-700">{tr("In the order they should appear. Co-authors must agree before the paper can be published. Enter the address of their KALYAN account and they can agree there; without one, the editors have to record their agreement.")}</p>
        <ol className="space-y-4">
          {d.authors.map((a, i) => (
            <li key={i} className="rounded-xl bg-stone-50 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label={a.me ? "Your name" : "Name"} value={a.name} onChange={(name) => author(i, { name })} required maxLength={120} />
                {a.me ? <div /> : <TextField label="E-mail address" type="email" value={a.email ?? ""} onChange={(email) => author(i, { email })} maxLength={254} hint="Never shown to readers or reviewers" />}
                <TextField label="Affiliation" value={a.affiliation ?? ""} onChange={(affiliation) => author(i, { affiliation })} maxLength={300} />
                <TextField label="ORCID iD" value={a.orcid ?? ""} onChange={(orcid) => author(i, { orcid })} maxLength={60} placeholder="0000-0000-0000-0000" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Check checked={!!a.corresponding} onChange={(corresponding) => author(i, { corresponding })}>{tr("Corresponding author")}</Check>
                <div className="flex gap-2">
                  {i > 0 && <Btn tone="plain" onClick={() => set({ authors: d.authors.map((x, j) => (j === i - 1 ? d.authors[i] : j === i ? d.authors[i - 1] : x)) })}>{tr("Move up")}</Btn>}
                  {!a.me && <Btn tone="plain" aria-label={a.name ? tr("Remove {name}", { name: a.name }) : tr("Remove author")} onClick={() => set({ authors: d.authors.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Btn>}
                </div>
              </div>
            </li>
          ))}
        </ol>
        {d.authors.length < 20 && <Btn tone="plain" className="mt-4" onClick={() => set({ authors: [...d.authors, { name: "" }] })}><Plus aria-hidden />{tr("Add a co-author")}</Btn>}
      </Section>

      <Section title="Method">
        <p className="mb-4 text-sm text-stone-700">{tr("Fill in what applies. Readers need these to repeat your calculations.")}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          {Object.entries(METHOD_FIELDS).map(([k, f]) => <AreaField key={k} label={f.label} hint={f.hint} rows={2} maxLength={1500} value={d.methodology[k as MethodField] ?? ""} onChange={(v) => set({ methodology: { ...d.methodology, [k]: v } })} />)}
        </div>
      </Section>

      <Section title="References and statements">
        <div className="space-y-5">
          <AreaField label="References" value={references} onChange={(v) => (setReferences(v), setDirty(true), setSaved(false))} rows={8} hint="One per line. Add a DOI or web address after a bar: Author, Title, Year | 10.1234/abcd" />
          <fieldset>
            <legend className="text-sm font-medium text-stone-800">{tr("Did you use AI tools for the text, the analysis or the pictures?")}</legend>
            <div className="mt-2 flex gap-6 text-sm">
              {([[false, "No"], [true, "Yes"]] as const).map(([value, text]) => <label key={text} className="flex min-h-11 items-center gap-2"><input type="radio" name="ai" checked={d.aiUsed === value} onChange={() => set({ aiUsed: value })} className="size-5 accent-amber-700" />{tr(text)}</label>)}
            </div>
          </fieldset>
          {d.aiUsed && <AreaField label="Which tools, and for what?" value={d.aiStatement ?? ""} onChange={(aiStatement) => set({ aiStatement })} rows={3} maxLength={2000} hint="Shown with the paper" />}
          <div className="grid gap-5 sm:grid-cols-2">
            <AreaField label="Funding" value={d.funding ?? ""} onChange={(funding) => set({ funding })} rows={2} maxLength={1000} />
            <AreaField label="Competing interests" value={d.competingInterests ?? ""} onChange={(competingInterests) => set({ competingInterests })} rows={2} maxLength={1000} />
          </div>
        </div>
      </Section>
      <Problem error={error} />
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-4 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
        <Btn type="submit" busy={!!busy}>{tr(s ? "Save changes" : "Save draft")}</Btn>
        <p role="status" className="text-sm text-stone-700">{tr(saved ? "Saved." : dirty ? "Not saved yet." : s ? "" : "You can add the PDF after the first save.")}</p>
      </div>
    </form>
  )
}
