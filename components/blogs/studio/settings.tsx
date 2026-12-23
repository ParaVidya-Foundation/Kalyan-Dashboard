"use client"

import { useRef, useState } from "react"
import { ImagePlus, Plus, Trash2, X } from "lucide-react"
import { AreaField, Btn, Field, SelectField, TextField } from "@/components/research/library/kit"
import { INPUT } from "@/components/research/library/styles"
import { DESKS, type DeskName } from "@/lib/blogs/desks"
import { referenceSchema, slugSchema, type Article, type Choices, type Picture } from "@/lib/blogs/types"
import { Img } from "../article-body"
import { ACCEPT } from "./upload"

export type Meta = Omit<Article, "content">
type Set = (change: Partial<Meta>) => void

/** What the fields may hold right now. A field that isn't right yet is left out of the save, so it never holds up the text. */
export const slugProblem = (slug: string | null) => (slug && !slugSchema.safeParse(slug).success ? "Use 3 to 100 small letters, digits or single hyphens." : null)
export const urlProblem = (url: string | null) => (url && !referenceSchema.safeParse({ text: "", url }).success ? "Enter a full address, starting with https://" : null)

const Group = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => (
  <details open={open} className="group border-b border-stone-200 py-1">
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-stone-900 [&::-webkit-details-marker]:hidden">{title}<Plus className="size-4 text-stone-500 transition-transform group-open:rotate-45" aria-hidden /></summary>
    <div className="space-y-4 pb-5 pt-1">{children}</div>
  </details>
)

export function Settings({ desk = "blog", meta, set, choices, address, taken, cover, onCover, busy }: { desk?: DeskName; meta: Meta; set: Set; choices: Choices; address: string; taken: string | null; cover: Picture | null; onCover: (file: File) => void; busy: boolean }) {
  const file = useRef<HTMLInputElement>(null)
  const title = meta.seoTitle || meta.title || "Title of the article", text = meta.seoDescription || meta.excerpt || meta.subtitle || "The first lines of the article."
  const ordered = choices.categories.filter((c) => !c.parent).flatMap((c) => [c, ...choices.categories.filter((s) => s.parent === c.id).map((s) => ({ ...s, name: `– ${s.name}` }))])
  return (
    <div className="px-5 pb-10 text-sm">
      <Group title="Cover picture" open>
        {cover && (
          <>
            <Img id={cover.id} size={cover} alt={meta.coverAlt} sizes="20rem" className="h-auto w-full rounded-xl" />
            <TextField label="Description for people who can't see it" value={meta.coverAlt} maxLength={300} onChange={(coverAlt) => set({ coverAlt })} />
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Btn tone="plain" busy={busy} onClick={() => file.current?.click()}><ImagePlus aria-hidden />{cover ? "Replace" : "Add a cover"}</Btn>
          {cover && <Btn tone="plain" onClick={() => set({ cover: null, coverAlt: "" })}>Remove</Btn>}
        </div>
        <input ref={file} type="file" accept={ACCEPT} hidden aria-label="Choose a cover" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onCover(f) }} />
      </Group>
      <Group title="Category and tags" open>
        <SelectField label="Category" value={meta.category ?? ""} onChange={(v) => set({ category: v || null })} options={[["", "Choose a category"], ...ordered.map((c): [string, string] => [c.id, c.name])]} />
        <Tags tags={meta.tags} known={choices.tags} onChange={(tags) => set({ tags })} />
      </Group>
      <Group title="Summary" open>
        <AreaField label="Summary" hint={`Shown in lists. Empty: the subtitle or the first lines. ${meta.excerpt.length}/400`} rows={4} maxLength={400} value={meta.excerpt} onChange={(excerpt) => set({ excerpt })} />
      </Group>
      <Group title="Sources and references">
        <References rows={meta.references} onChange={(references) => set({ references })} />
      </Group>
      <Group title="Search engines and address">
        <Field label="Address" hint={slugProblem(meta.slug) ?? (taken && taken === meta.slug ? "That address is taken." : DESKS[desk].article(meta.slug || address || "…"))}>
          {(id, h) => <input id={id} aria-describedby={h} aria-invalid={!!slugProblem(meta.slug) || (!!taken && taken === meta.slug)} className={INPUT} value={meta.slug ?? ""} maxLength={100} placeholder={address || "Made from the title"} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") || null })} />}
        </Field>
        <TextField label="Title for search engines" hint={`Empty: the title. ${meta.seoTitle.length}/70`} maxLength={70} value={meta.seoTitle} onChange={(seoTitle) => set({ seoTitle })} />
        <AreaField label="Description for search engines" hint={`Empty: the summary. ${meta.seoDescription.length}/200`} rows={3} maxLength={200} value={meta.seoDescription} onChange={(seoDescription) => set({ seoDescription })} />
        <div aria-label="How a search result may look" role="group" className="rounded-xl border border-stone-200 p-3">
          <p className="truncate text-xs text-stone-600">{DESKS[desk].crumb} › {meta.slug || address || "…"}</p>
          <p className="line-clamp-1 text-base text-blue-800">{title}</p>
          <p className="line-clamp-2 text-xs text-stone-700">{text}</p>
        </div>
      </Group>
    </div>
  )
}

function Tags({ tags, known, onChange }: { tags: string[]; known: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState("")
  const add = (raw: string) => {
    const fresh = raw.split(",").map((t) => t.trim().replace(/\s+/g, " ").slice(0, 40)).filter((t) => t.length > 1)
    const all = [...tags]
    for (const t of fresh) if (all.length < 8 && !all.some((x) => x.toLowerCase() === t.toLowerCase())) all.push(t)
    if (all.length !== tags.length) onChange(all)
    setText("")
  }
  return (
    <Field label="Tags" hint={`Press Enter after each tag. ${tags.length}/8`}>
      {(id, h) => (
        <>
          {tags.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {tags.map((t) => <li key={t} className="inline-flex items-center rounded-full bg-stone-100 pl-3 text-stone-800">{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))} className="grid size-8 place-items-center rounded-full hover:bg-stone-200"><X className="size-3.5" aria-hidden /></button></li>)}
            </ul>
          )}
          <input id={id} aria-describedby={h} list={`${id}l`} className={INPUT} value={text} maxLength={60} disabled={tags.length >= 8} onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))} onBlur={() => text && add(text)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text) } }} />
          <datalist id={`${id}l`}>{known.filter((k) => !tags.includes(k)).map((k) => <option key={k} value={k} />)}</datalist>
        </>
      )}
    </Field>
  )
}

function References({ rows, onChange }: { rows: Meta["references"]; onChange: (rows: Meta["references"]) => void }) {
  const set = (i: number, change: Partial<Meta["references"][number]>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...change } : r)))
  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-600">Books, papers and pages this article relies on. They are listed below the text.</p>
      {rows.map((r, i) => (
        <fieldset key={i} className="space-y-2 rounded-xl border border-stone-200 p-3">
          <legend className="px-1 text-xs font-medium text-stone-600">Reference {i + 1}</legend>
          <textarea aria-label="Author, title, year" placeholder="Author, title, year, page" rows={2} maxLength={600} className={INPUT} value={r.text} onChange={(e) => set(i, { text: e.target.value })} />
          <input aria-label="Web address (optional)" placeholder="https://… (optional)" type="url" maxLength={500} aria-invalid={!!urlProblem(r.url)} className={INPUT} value={r.url ?? ""} onChange={(e) => set(i, { url: e.target.value || null })} />
          {urlProblem(r.url) && <p className="text-xs text-red-800">{urlProblem(r.url)}</p>}
          <button type="button" onClick={() => onChange(rows.filter((_, k) => k !== i))} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-red-800 hover:underline"><Trash2 className="size-3.5" aria-hidden />Remove</button>
        </fieldset>
      ))}
      {rows.length < 60 && <Btn tone="plain" onClick={() => onChange([...rows, { text: "", url: null }])}><Plus aria-hidden />Add a reference</Btn>}
    </div>
  )
}
