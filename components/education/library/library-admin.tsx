"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, CheckCircle2, Eye, EyeOff, FilePlus2, History, Loader2, RotateCcw, Save, Send } from "lucide-react"
import { ENTRIES, entrySchema, linkedSlugs, type Entry, type EntryInput } from "@/lib/library"
import { searchLibrary } from "@/lib/library/search"
import { cn } from "@/lib/utils"
import { useLibrary } from "./library-context"
import { EntryArticle } from "./entry-article"

type Row = { slug: string; data: unknown; status: "draft" | "published"; hidden: boolean; draft: unknown | null; updated_at: string }
type Revision = { id: number; status: string; hidden: boolean; note: string | null; created_at: string; data: unknown }

const TEMPLATE: EntryInput = {
  slug: "new-term",
  term: "New term",
  category: "foundations",
  level: "beginner",
  status: "draft",
  aliases: [],
  tags: [],
  short: "One or two plain sentences for a beginner. No links here.",
  meaning: "What it is. Link other entries like [[lagna]] or [[house-7|the 7th house]].",
  examples: [],
  rules: [],
  schools: [],
  related: [],
  references: [{ source: "bphs", kind: "classical", note: "What the source says, in your own words.", checked: false }],
  facts: [],
}

const pretty = (v: unknown) => JSON.stringify(v, null, 2)

/**
 * The editors' workflow: pick or create an entry, edit its JSON with live checks and a preview,
 * then save a draft or publish. Published edits override the repository's entry for every reader;
 * Revert removes the edit. Every save is kept as a revision. Needs `library.manage`.
 */
export function LibraryAdmin() {
  const lib = useLibrary()
  const params = useSearchParams()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [access, setAccess] = useState<"loading" | "ok" | "denied" | "unavailable">("loading")
  const [filter, setFilter] = useState("")
  const [slug, setSlug] = useState<string | null>(params.get("slug"))
  const [text, setText] = useState("")
  const [note, setNote] = useState("")
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [revisions, setRevisions] = useState<Revision[]>([])

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/library", { cache: "no-store" }).catch(() => null)
    if (!r || r.status === 404 || r.status === 401) return setAccess("denied")
    if (!r.ok) return setAccess("unavailable")
    setRows(((await r.json()) as { rows: Row[] }).rows)
    setAccess("ok")
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const rowBySlug = useMemo(() => new Map((rows ?? []).map((r) => [r.slug, r])), [rows])
  const repo = useMemo(() => new Map(ENTRIES.map((e) => [e.slug, e])), [])

  // Open an entry: its draft if there is one, else the published edit, else the repository's text.
  useEffect(() => {
    if (!slug || access !== "ok") return
    const row = rowBySlug.get(slug)
    const source = row?.draft ?? row?.data ?? lib.bySlug.get(slug) ?? repo.get(slug)
    setText(pretty(source ?? { ...TEMPLATE, slug }))
    setMessage(null)
    setPreview(false)
    void fetch(`/api/admin/library?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { revisions: [] }))
      .then((b: { revisions: Revision[] }) => setRevisions(b.revisions ?? []))
      .catch(() => setRevisions([]))
  }, [slug, access, rowBySlug, lib, repo])

  const parsed = useMemo(() => {
    if (!text) return null
    try {
      return entrySchema.safeParse(JSON.parse(text))
    } catch (e) {
      return { success: false as const, error: { issues: [{ path: [], message: `Not valid JSON: ${(e as Error).message}` }] } }
    }
  }, [text])
  const entry: Entry | null = parsed?.success ? parsed.data : null
  const brokenLinks = entry ? [...linkedSlugs(entry), ...entry.related].filter((s) => !lib.bySlug.has(s) && s !== entry.slug) : []
  const renamed = entry && slug && entry.slug !== slug && !rowBySlug.has(entry.slug)

  const send = async (body: object, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const r = await fetch("/api/admin/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const b = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error((b as { error?: string }).error ?? "That change couldn't be saved.")
      setMessage({ ok: true, text: done })
      await load()
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  if (access === "loading") return <p className="flex items-center gap-2 text-stone-600"><Loader2 className="size-4 animate-spin" aria-hidden /> Checking your access…</p>
  if (access === "denied")
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-stone-900">Library editing</h1>
        <p className="mt-2 text-stone-600">Editing needs a library editor account (the <code>library.manage</code> permission). Sign in with one, or ask an administrator.</p>
        <Link href="/education/library" className="mt-4 inline-block text-amber-700 hover:underline">Back to the library</Link>
      </div>
    )
  if (access === "unavailable")
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-semibold">Library database unavailable</h1>
        <p className="mt-2">The knowledge-library migration (supabase/migrations/20261217100000_knowledge_library.sql) may not be applied yet. The library itself still works from the repository's entries.</p>
      </div>
    )

  const list = searchLibrary(filter, {}, lib).map((h) => h.entry)
  const extra = (rows ?? []).filter((r) => !lib.bySlug.has(r.slug)) // drafts of new entries and hidden ones
  const row = slug ? rowBySlug.get(slug) : undefined

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="min-w-0">
        <h1 className="text-xl font-semibold text-stone-900">Edit the library</h1>
        <p className="mt-1 text-sm text-stone-600">{rows?.length ?? 0} edited in the database · {ENTRIES.length} in the repository</p>
        <button type="button" onClick={() => setSlug(`new-${Date.now().toString(36)}`)} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-stone-900 px-3 text-sm font-medium text-white">
          <FilePlus2 className="size-4" aria-hidden /> New entry
        </button>
        <label htmlFor="admin-filter" className="sr-only">Find an entry</label>
        <input id="admin-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find an entry" className="mt-3 h-10 w-full rounded-lg border border-stone-300 px-3 text-sm" />
        <ul className="mt-2 max-h-[60vh] space-y-0.5 overflow-y-auto">
          {[...extra.map((r) => ({ slug: r.slug, term: `${(r.draft ?? r.data) && (((r.draft ?? r.data) as { term?: string }).term ?? r.slug)}` })), ...list].map((e) => {
            const r = rowBySlug.get(e.slug)
            return (
              <li key={e.slug}>
                <button type="button" onClick={() => setSlug(e.slug)} className={cn("flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm", slug === e.slug ? "bg-amber-100 text-amber-900" : "text-stone-700 hover:bg-stone-100")}>
                  <span className="truncate">{e.term}</span>
                  {r && <span className="shrink-0 text-[10.5px] uppercase text-stone-500">{r.hidden ? "hidden" : r.draft ? "draft*" : r.status}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </aside>

      <section className="min-w-0">
        {!slug ? (
          <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">Choose an entry to edit, or start a new one.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-lg font-semibold text-stone-900">{entry?.term ?? slug}</h2>
              <span className="text-xs text-stone-500">
                {row ? (row.hidden ? "Hidden from readers" : row.status === "published" ? (row.draft ? "Published, with an unpublished draft" : "Published edit") : "Draft, not visible") : repo.has(slug) ? "Repository version" : "New"}
              </span>
              <button type="button" onClick={() => setPreview((p) => !p)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm">
                <Eye className="size-4" aria-hidden /> {preview ? "Edit" : "Preview"}
              </button>
            </div>

            {preview && entry ? (
              <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6"><EntryArticle entry={entry} preview /></div>
            ) : (
              <>
                <label htmlFor="entry-json" className="sr-only">Entry as JSON</label>
                <textarea id="entry-json" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="mt-4 h-[60vh] w-full rounded-xl border border-stone-300 bg-white p-3 font-mono text-[13px] leading-5" />
                <p className="mt-1 text-xs text-stone-500">Fields and rules: docs/knowledge-library.md. Use [[slug]] or [[slug|label]] for links. Mark checked: true on a reference only after comparing it with a copy of the named edition.</p>
              </>
            )}

            <div className="mt-3 space-y-1 text-sm">
              {parsed && !parsed.success && parsed.error.issues.slice(0, 6).map((i, n) => (
                <p key={n} className="flex items-start gap-1.5 text-red-700"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{i.path.join(".") || "entry"}: {i.message}</p>
              ))}
              {brokenLinks.length > 0 && <p className="flex items-start gap-1.5 text-amber-800"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />Links to entries that don't exist: {brokenLinks.join(", ")}</p>}
              {renamed && <p className="text-amber-800">The slug differs from the entry you opened: saving creates a separate entry.</p>}
              {entry && !brokenLinks.length && <p className="flex items-center gap-1.5 text-emerald-700"><CheckCircle2 className="size-4" aria-hidden />Valid entry.</p>}
            </div>

            <label htmlFor="edit-note" className="mt-4 block text-sm font-medium text-stone-700">Note for the history (optional)</label>
            <input id="edit-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="mt-1 h-10 w-full rounded-lg border border-stone-300 px-3 text-sm" placeholder="What changed and on what source" />

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={!entry || busy} onClick={() => send({ action: "draft", entry, note: note || undefined }, "Draft saved. Readers still see the published version.")} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium disabled:opacity-50">
                <Save className="size-4" aria-hidden /> Save draft
              </button>
              <button type="button" disabled={!entry || busy || brokenLinks.length > 0} onClick={() => send({ action: "publish", entry, note: note || undefined }, "Published. Readers see it within a few minutes.")} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-sm font-medium text-white disabled:opacity-50">
                <Send className="size-4" aria-hidden /> Publish
              </button>
              {row?.hidden ? (
                <button type="button" disabled={busy} onClick={() => send({ action: "unhide", slug }, "Shown again.")} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm">
                  <Eye className="size-4" aria-hidden /> Show to readers
                </button>
              ) : (
                <button type="button" disabled={!entry || busy} onClick={() => confirm(`Hide “${entry?.term}” from readers?`) && send({ action: "hide", entry }, "Hidden from readers.")} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm disabled:opacity-50">
                  <EyeOff className="size-4" aria-hidden /> Hide
                </button>
              )}
              {row && (
                <button type="button" disabled={busy} onClick={() => confirm("Remove the database edit? Readers will see the repository's version (or nothing, for a new entry). The history is kept.") && send({ action: "revert", slug }, "Reverted to the repository version.")} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm">
                  <RotateCcw className="size-4" aria-hidden /> Revert
                </button>
              )}
              {busy && <Loader2 className="size-5 animate-spin self-center text-stone-500" aria-hidden />}
            </div>
            {message && <p role="status" className={cn("mt-3 text-sm", message.ok ? "text-emerald-700" : "text-red-700")}>{message.text}</p>}

            {revisions.length > 0 && (
              <div className="mt-8">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><History className="size-4" aria-hidden /> History</h3>
                <ul className="mt-2 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white text-sm">
                  {revisions.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <span className="text-stone-500">{new Date(r.created_at).toLocaleString()}</span>
                      <span className="text-xs uppercase text-stone-500">{r.hidden ? "hidden" : r.status}</span>
                      <span className="min-w-0 flex-1 truncate text-stone-700">{r.note}</span>
                      <button type="button" onClick={() => setText(pretty(r.data))} className="text-amber-700 hover:underline">Load</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
