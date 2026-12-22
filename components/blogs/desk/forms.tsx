"use client"

import { useState } from "react"
import Link from "next/link"
import { AreaField, Btn, Check, Pill, Problem, Section, SelectField, TextField, When } from "@/components/research/library/kit"
import { CARD, INPUT, LINK } from "@/components/research/library/styles"
import { cleanFiles } from "@/lib/blogs/actions"
import { PUBLISHING, type DeskAuthor, type DeskReport, type DeskTerms, type Publishing, type Settings } from "@/lib/blogs/types"
import { personHref, REPORT_REASONS } from "@/lib/research/types"
import { Dialog } from "../dialog"
import { useRun } from "./run"

export function ReportRow({ report: r }: { report: DeskReport }) {
  const { run, busy, error } = useRun()
  const [text, setText] = useState("")
  return (
    <li className={`${CARD} space-y-3 p-5 text-sm`}>
      <div className="flex flex-wrap items-center gap-2"><Pill tone="bg-red-50 text-red-900 ring-red-200">{REPORT_REASONS[r.reason]}</Pill><When at={r.at} time /><span className="text-stone-600">from {r.reporter ?? "a guest"}{r.contact && ` (${r.contact})`}</span></div>
      <p><Link href={`/admin/blogs/${r.blog}`} className={LINK}>{r.title || "Untitled"}</Link> <span className="text-stone-600">by {r.author}</span></p>
      <p className="whitespace-pre-wrap break-words text-stone-800">{r.description}</p>
      {r.status === "open" ? (
        <>
          <AreaField label="What was decided" rows={2} maxLength={2000} value={text} onChange={setText} />
          <Problem error={error} />
          <div className="flex flex-wrap gap-2">
            <Btn busy={busy === "resolved"} disabled={!!busy || text.trim().length < 5} onClick={() => void run("reportSet", { p_id: r.id, p_status: "resolved", p_resolution: text }, "resolved")}>Resolved</Btn>
            <Btn tone="plain" busy={busy === "dismissed"} disabled={!!busy || text.trim().length < 5} onClick={() => void run("reportSet", { p_id: r.id, p_status: "dismissed", p_resolution: text }, "dismissed")}>No action needed</Btn>
          </div>
        </>
      ) : <p className="text-stone-700"><span className="font-medium">{r.status === "resolved" ? "Resolved" : "No action needed"}:</span> {r.resolution}</p>}
    </li>
  )
}

export function AuthorRow({ author: a, me }: { author: DeskAuthor; me: boolean }) {
  const { run, busy, error } = useRun()
  const [open, setOpen] = useState(false)
  const [rule, setRule] = useState<Publishing>(a.publishing)
  const [note, setNote] = useState(a.note ?? "")
  return (
    <li className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-4 text-sm`}>
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2"><Link href={personHref(a.slug)} className={LINK}>{a.name}</Link><span className="break-all text-stone-600">@{a.slug}</span>{a.publishing !== "default" && <Pill tone={a.publishing === "blocked" ? "bg-red-50 text-red-900 ring-red-200" : undefined}>{PUBLISHING[a.publishing]}</Pill>}</p>
        <p className="text-stone-600"><Link href={`/admin/blogs?author=${a.slug}`} className={LINK}>{a.articles} {a.articles === 1 ? "article" : "articles"}</Link> · {a.published} published · {a.approved} approved · {a.rejected} not accepted · {a.reads} reads{a.last && <> · last edit <When at={a.last} /></>}</p>
        {a.note && <p className="text-stone-700">Note: {a.note}</p>}
      </div>
      {!me && <Btn tone="plain" onClick={() => setOpen(true)}>Publishing rights</Btn>}
      {open && (
        <Dialog title={`Publishing rights of ${a.name}`} onClose={() => setOpen(false)}>
          <SelectField label="Rule" value={rule} onChange={(v) => setRule(v as Publishing)} options={Object.entries(PUBLISHING)} />
          <AreaField label={rule === "blocked" ? "Why (only administrators see this)" : "Note (only administrators see this)"} rows={3} maxLength={1000} value={note} onChange={setNote} />
          <Problem error={error} />
          <div className="flex justify-end"><Btn busy={!!busy} disabled={rule === "blocked" && note.trim().length < 10} onClick={async () => { if ((await run("author", { p_user: a.id, p_publishing: rule, p_note: note || null })).ok) setOpen(false) }}>Save</Btn></div>
        </Dialog>
      )}
    </li>
  )
}

type Category = DeskTerms["categories"][number]
export function Terms({ terms }: { terms: DeskTerms }) {
  const { run, busy, error, setError } = useRun()
  const [edit, setEdit] = useState<Partial<Category> | null>(null)
  const [tag, setTag] = useState<{ id: string; name: string; was: string } | null>(null)
  const [drop, setDrop] = useState<{ kind: "category" | "tag"; id: string; name: string; count: number } | null>(null)
  const [find, setFind] = useState("")
  const set = (c: Partial<Category>) => setEdit((e) => ({ ...e, ...c }))
  const open = <T,>(f: (v: T) => void, v: T) => (setError(null), f(v))
  const tags = terms.tags.filter((t) => t.name.toLowerCase().includes(find.trim().toLowerCase()))
  return (
    <>
      <Section title="Categories" action={<Btn onClick={() => open(setEdit, { position: 100, active: true })}>New category</Btn>}>
        <ul className="divide-y divide-stone-200 text-sm">
          {terms.categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><span className="font-medium">{c.parent && "– "}{c.name}</span> <span className="break-all text-stone-600">/{c.slug} · {c.count} {c.count === 1 ? "article" : "articles"}</span> {!c.active && <Pill>Off</Pill>}</div>
              <div className="flex gap-2"><Btn tone="plain" className="min-h-10 px-4" onClick={() => open(setEdit, c)} aria-label={`Edit ${c.name}`}>Edit</Btn><Btn tone="danger" className="min-h-10 px-4" disabled={c.count > 0} onClick={() => open(setDrop, { kind: "category" as const, ...c })} aria-label={`Delete ${c.name}`}>Delete</Btn></div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Tags">
        <p className="mb-3 text-sm text-stone-600">Authors make tags as they write. Give one the name of another to join them.</p>
        <input type="search" aria-label="Find a tag" placeholder="Find a tag" value={find} onChange={(e) => setFind(e.target.value)} className={INPUT} />
        {tags.length ? (
          <ul className="mt-2 max-h-96 divide-y divide-stone-200 overflow-y-auto text-sm">
            {tags.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span>{t.name} <span className="text-stone-600">({t.count})</span></span><span className="flex gap-2"><Btn tone="plain" className="min-h-10 px-4" onClick={() => open(setTag, { id: t.id, name: t.name, was: t.name })} aria-label={`Rename ${t.name}`}>Rename</Btn><Btn tone="danger" className="min-h-10 px-4" onClick={() => open(setDrop, { kind: "tag" as const, ...t })} aria-label={`Delete ${t.name}`}>Delete</Btn></span></li>)}
          </ul>
        ) : <p className="mt-3 text-sm text-stone-600">No tags{find && " with this name"}.</p>}
      </Section>
      {edit && (
        <Dialog title={edit.id ? "Edit category" : "New category"} onClose={() => setEdit(null)}>
          <TextField label="Name" value={edit.name ?? ""} maxLength={80} onChange={(name) => set({ name })} />
          <TextField label="Address" hint="Empty: made from the name." value={edit.slug ?? ""} maxLength={60} onChange={(slug) => set({ slug })} />
          <AreaField label="Description" rows={3} maxLength={400} value={edit.description ?? ""} onChange={(description) => set({ description })} />
          <SelectField label="Part of" value={edit.parent ?? ""} onChange={(v) => set({ parent: v || null })} options={[["", "Nothing (a main category)"], ...terms.categories.filter((c) => !c.parent && c.id !== edit.id).map((c): [string, string] => [c.id, c.name])]} />
          <TextField label="Place in the list" type="number" min={0} max={9999} value={edit.position ?? 100} onChange={(v) => set({ position: Number(v) })} />
          <Check checked={edit.active ?? true} onChange={(active) => set({ active })}>Offered to authors and shown to readers</Check>
          <Problem error={error} />
          <div className="flex justify-end"><Btn busy={!!busy} disabled={(edit.name ?? "").trim().length < 2} onClick={async () => { if ((await run("category", { p_id: edit.id ?? null, p: { name: edit.name!, slug: edit.slug ?? "", description: edit.description ?? "", parent: edit.parent ?? null, position: edit.position ?? 100, active: edit.active ?? true } })).ok) setEdit(null) }}>Save</Btn></div>
        </Dialog>
      )}
      {tag && (
        <Dialog title={`Rename “${tag.was}”`} onClose={() => setTag(null)}>
          <TextField label="Name" value={tag.name} maxLength={40} onChange={(name) => setTag({ ...tag, name })} />
          {terms.tags.some((t) => t.id !== tag.id && t.name.toLowerCase() === tag.name.trim().toLowerCase()) && <p className="text-sm text-stone-700">There is a tag with this name. The two become one.</p>}
          <Problem error={error} />
          <div className="flex justify-end"><Btn busy={!!busy} disabled={tag.name.trim().length < 2} onClick={async () => { if ((await run("tag", { p_id: tag.id, p_name: tag.name })).ok) setTag(null) }}>Save</Btn></div>
        </Dialog>
      )}
      {drop && (
        <Dialog title={`Delete “${drop.name}”`} onClose={() => setDrop(null)}>
          <p className="text-sm text-stone-700">{drop.count ? `${drop.count} ${drop.count === 1 ? "article loses" : "articles lose"} this tag. ` : ""}This can&apos;t be undone.</p>
          <Problem error={error} />
          <div className="flex justify-end gap-2"><Btn tone="plain" onClick={() => setDrop(null)}>Cancel</Btn><Btn tone="danger" busy={!!busy} onClick={async () => { if ((await run(drop.kind === "tag" ? "tagDelete" : "categoryDelete", { p_id: drop.id })).ok) setDrop(null) }}>Delete</Btn></div>
        </Dialog>
      )}
    </>
  )
}

export function Rules({ settings, files }: { settings: Settings; files: number }) {
  const { run, busy, error } = useRun()
  const [s, setS] = useState(settings)
  const [saved, setSaved] = useState(false)
  const [swept, setSwept] = useState<string | null>(null)
  const set = (c: Partial<Settings>) => (setSaved(false), setS({ ...s, ...c }))
  return (
    <>
      <Section title="Who may publish">
        <div className="max-w-xl space-y-4">
          <Check checked={s.writingOpen} onChange={(writingOpen) => set({ writingOpen })}>New articles can be started</Check>
          <Check checked={s.reviewAll} onChange={(reviewAll) => set({ reviewAll })}>Every article is reviewed, whoever wrote it (apart from authors with the right to publish without review)</Check>
          <TextField label="Approved articles before an author may publish directly" type="number" min={1} max={100} disabled={s.reviewAll} value={s.trustedAfter} onChange={(v) => set({ trustedAfter: Number(v) })} />
          <Problem error={error} />
          <div className="flex items-center gap-3"><Btn busy={!!busy} onClick={async () => setSaved((await run("settings", { p: s })).ok)}>Save</Btn>{saved && <span role="status" className="text-sm text-emerald-800">Saved</span>}</div>
        </div>
      </Section>
      <Section title="Unused pictures">
        <p className="max-w-xl text-sm text-stone-700">Pictures that no text, no earlier version and no published article uses any more are removed by themselves, a few at a time. {files ? `${files} stored files are waiting.` : "None are waiting."} You can also do it now.</p>
        <div className="mt-4 flex items-center gap-3"><Btn tone="plain" busy={swept === ""} onClick={async () => { setSwept(""); const r = await cleanFiles().catch(() => null); setSwept(r?.ok ? "Done" : (r?.message ?? "Couldn't reach the server. Please try again.")) }}>Clean up now</Btn>{swept && <span role="status" className="text-sm">{swept}</span>}</div>
      </Section>
    </>
  )
}
