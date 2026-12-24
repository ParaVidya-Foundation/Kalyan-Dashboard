"use client"

import { useState } from "react"
import Link from "next/link"
import { Btn, Pill, Problem, Section } from "@/components/research/library/kit"
import { INPUT, LINK } from "@/components/research/library/styles"
import { KINDS, LANGUAGES, SCHOOLS } from "@/lib/scripture/catalog"
import type { Catalogue } from "@/lib/server/scripture/store"
import { request } from "@/lib/services/http"

type Found = { missing: string | null; verses: { work: string; verse: string }[]; hits: { edition: string; address: string; page: string | null; score: number; content: string }[] }
const post = <T,>(body: object) => request<T>("/api/admin/scripture", { method: "POST", body: JSON.stringify(body) })

/** Editions with their rights, import state and visibility, and a look at what the search finds. For administrators. */
export function ScriptureDesk({ initial, ai }: { initial: Catalogue; ai: { answers: boolean; meaning: boolean } }) {
  const [data, setData] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string } | null>(null)
  const [question, setQuestion] = useState("")
  const [found, setFound] = useState<Found | null>(null)
  const [kind, setKind] = useState("")
  /** Making a text public asks once more, with its rights in view. */
  const [sure, setSure] = useState<string | null>(null)
  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key)
    setError(null)
    await work().catch((e: Error) => setError({ message: e.message }))
    setBusy(null)
  }
  const editions = data.editions.filter((e) => !kind || (kind === "staff" ? e.visibility === "staff" : kind === "problem" ? e.error || e.warnings.length : e.kind === kind))
  const sum = (of: (e: Catalogue["editions"][number]) => number) => data.editions.reduce((n, e) => n + of(e), 0).toLocaleString("en")
  return (
    <div className="space-y-6">
      <Problem error={error} />
      <Section title="State">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
          {[
            ["Texts with content", `${new Set(data.editions.map((e) => e.work)).size} of ${data.works.length}`],
            ["Editions", String(data.editions.length)],
            ["Passages", sum((e) => e.passages)],
            ["With vectors", sum((e) => e.vectors)],
            ["AI answers", ai.answers ? "On" : "Off: no key"],
          ].map(([name, value]) => <div key={name}><dt className="text-stone-600">{name}</dt><dd className="mt-1 text-lg font-semibold text-stone-900">{value}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm text-stone-600">
          {ai.meaning ? "Search uses meaning and words." : "Search uses words only until the AI service is set up."} Texts are loaded, and loaded again after a failure, with <code>pnpm scripture sync</code>. AI use is shared with the <Link href="/admin/books" className={LINK}>book library</Link>.
        </p>
      </Section>

      <Section title="Editions" action={
        <select aria-label="Show" value={kind} onChange={(e) => setKind(e.target.value)} className={`${INPUT} w-auto`}>
          <option value="">All</option><option value="staff">Administrators only</option><option value="problem">With notes or errors</option>
          {Object.entries(KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      }>
        <ul className="divide-y divide-stone-200">
          {editions.map((e) => (
            <li key={e.edition} className="space-y-2 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-stone-900">{[e.author, e.title].filter(Boolean).join(": ")}</span>
                <Pill tone={e.visibility === "public" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : undefined}>{e.visibility === "public" ? "Everyone" : "Administrators only"}</Pill>
                {e.error && <Pill tone="bg-red-50 text-red-900 ring-red-200">Last import failed</Pill>}
              </div>
              <p className="text-stone-600">{[KINDS[e.kind], LANGUAGES[e.language], e.school && SCHOOLS[e.school], `${e.verses} verses in ${e.passages} passages`, `${e.vectors} vectors`, `loaded ${e.importedAt.slice(0, 10)}`].filter(Boolean).join(" · ")}</p>
              <p className="text-stone-600">Rights: {e.rights} Source: <a href={e.sourceUrl} target="_blank" rel="noreferrer" className={LINK}>{e.source}</a>, {e.licence}.</p>
              {e.error && <p className="text-red-900">{e.error}</p>}
              {!!e.warnings.length && <details><summary className="min-h-8 cursor-pointer font-medium text-amber-900">{e.warnings.length} notes from the import</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-stone-700">{e.warnings.map((w) => <li key={w}>{w}</li>)}</ul></details>}
              <div className="flex flex-wrap items-center gap-3">
                {e.visibility === "public" ? (
                  <Btn tone="plain" busy={busy === e.edition} onClick={() => void run(e.edition, async () => setData(await post({ action: "visibility", edition: e.edition, visibility: "staff" })))}>Hide from readers</Btn>
                ) : sure === e.edition ? (
                  <>
                    <span className="text-stone-800">Are you sure this text may be published?</span>
                    <Btn busy={busy === e.edition} onClick={() => void run(e.edition, async () => { setData(await post({ action: "visibility", edition: e.edition, visibility: "public" })); setSure(null) })}>Yes, show it to everyone</Btn>
                    <Btn tone="plain" onClick={() => setSure(null)}>Cancel</Btn>
                  </>
                ) : <Btn tone="plain" onClick={() => setSure(e.edition)}>Show to everyone</Btn>}
              </div>
            </li>
          ))}
          {!editions.length && <li className="py-4 text-sm text-stone-600">Nothing here.</li>}
        </ul>
      </Section>

      <Section title="Try the search">
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void run("search", async () => setFound(await post<Found>({ action: "search", question }))) }}>
          <input aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={600} className={`${INPUT} min-w-56 flex-1`} />
          <Btn type="submit" busy={busy === "search"} disabled={question.trim().length < 2}>Search</Btn>
        </form>
        {found && (
          <div className="mt-4 space-y-3 text-sm" aria-live="polite">
            {found.missing && <p>{found.missing}</p>}
            {!!found.verses.length && <p>Recognised: {found.verses.map((v) => `${v.work} ${v.verse}`).join(", ")}</p>}
            {!found.missing && !found.hits.length && <p>Nothing found.</p>}
            <ol className="space-y-3">{found.hits.map((h, i) => <li key={i}><span className="font-medium">{h.edition} {h.address}{h.page && `, p. ${h.page}`}</span><p className="text-stone-700">{h.content}</p></li>)}</ol>
          </div>
        )}
      </Section>
    </div>
  )
}
