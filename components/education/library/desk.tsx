"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { AreaField, Btn, Check, Empty, Pill, Problem, Section, SelectField, TextField, When } from "@/components/research/library/kit"
import { CARD } from "@/components/research/library/styles"
import { subjectName, SUBJECTS, type Subject } from "@/lib/books/subjects"
import { BOOK_FILE_TYPES, MAX_BOOK_BYTES, type BookAction, type BookPassage } from "@/lib/books/types"
import { DAILY_NEURONS, neurons } from "@/lib/books/usage"
import type { LibraryStats, listLibrary } from "@/lib/server/books/library"
import { ApiError, request } from "@/lib/services/http"

type Book = Awaited<ReturnType<typeof listLibrary>>[number]
type Library = { books: Book[]; stats: LibraryStats }
type Service = { name: string; provider: string; model: string; ready: boolean }
type Failure = { message: string } | null

const SUBJECT_LIST = Object.entries(SUBJECTS) as [Subject, string][]
const GREEN = "bg-emerald-50 text-emerald-900 ring-emerald-200"
const AMBER = "bg-amber-50 text-amber-900 ring-amber-300"
const RED = "bg-red-50 text-red-900 ring-red-200"
const BLUE = "bg-sky-50 text-sky-900 ring-sky-200"
/** The free Supabase plan stops accepting data at 500 MB. */
const DATABASE_LIMIT = 500 * 1024 * 1024
const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`
const number = (n: number) => n.toLocaleString("en-GB")
const explain = (error: unknown): Failure => ({ message: error instanceof ApiError ? error.message : "Couldn't reach the server. Please try again." })
const post = <T,>(url: string, body: unknown) => request<T>(url, { method: "POST", body: JSON.stringify(body) })

const newest = (b: Book) => b.ingestions.find((j) => j.status !== "uploading")
const isActive = (b: Book) => ["queued", "running"].includes(newest(b)?.status ?? "")
const unread = (b: Book) => (b.ingestions.find((j) => j.id === b.active_ingestion_id)?.stats ?? {}) as { ocrPages?: number; ocrConfidence?: number | null; unread?: number[]; unreadPages?: number }

function State({ book }: { book: Book }) {
  const job = newest(book)
  if (job?.status === "running") return <Pill tone={BLUE}>Processing: {job.pages_done} of {job.pages_total ?? "?"} pages</Pill>
  if (job?.status === "queued") return <Pill tone={BLUE}>{job.run_after ? <>Waiting until <When at={job.run_after} time /></> : "Waiting"}</Pill>
  if (book.missing_since) return <Pill tone={AMBER}>File missing, hidden</Pill>
  if (job?.status === "failed") return <Pill tone={RED}>{book.active_ingestion_id ? "Update failed" : "Failed"}</Pill>
  if (!book.active_ingestion_id) return <Pill>No text yet</Pill>
  return book.status === "published" ? <Pill tone={GREEN}>Searchable</Pill> : <Pill>Switched off</Pill>
}

export function LibraryDesk({ initial, services }: { initial: Library; services: Service[] }) {
  const [{ books, stats }, setLibrary] = useState(initial)
  const [error, setError] = useState<Failure>(null)
  const load = useCallback(async () => {
    try {
      setLibrary(await request<Library>("/api/admin/books"))
      setError(null)
    } catch (e) {
      setError(explain(e))
    }
  }, [])
  const active = books.some(isActive)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 10_000)
    return () => clearInterval(timer)
  }, [active, load])

  return (
    <>
      <Problem error={error} />
      <Health books={books} stats={stats} services={services} />
      <Attention books={books} stats={stats} onChange={load} />
      <SourceSearch books={books} />
      <Section title={`Books (${books.length})`}>
        {books.length ? <ul className="divide-y divide-stone-200">{books.map((b) => <BookRow key={b.id} book={b} onChange={load} />)}</ul> : <Empty title="No books yet">Add one below, or put files in the library folder and run the sync.</Empty>}
      </Section>
      <AddBook onChange={load} />
      <UsageTable stats={stats} />
    </>
  )
}

function Health({ books, stats, services }: { books: Book[]; stats: LibraryStats; services: Service[] }) {
  const today = new Date().toISOString().slice(0, 10)
  const used = stats.usage.filter((u) => u.day === today).reduce((n, u) => n + (neurons(u) ?? 0), 0)
  const failed = books.filter((b) => newest(b)?.status === "failed").length
  const tiles: [string, string, string][] = [
    ["Searchable books", `${books.filter((b) => b.active_ingestion_id && b.status === "published" && !b.missing_since).length} of ${books.length}`, failed ? `${failed} failed` : "None failed"],
    ["Pages read", number(stats.pages), `${number(stats.passages)} passages`],
    ["Search by meaning", stats.passages ? `${Math.floor((stats.vectors / stats.passages) * 100)}%` : "0%", stats.vectors < stats.passages ? "The rest is found by words only" : "Every passage has a vector"],
    ["Database", mb(stats.databaseBytes), `${mb(stats.libraryBytes)} books, limit ${mb(DATABASE_LIMIT)}`],
    ["Free AI allowance today", `${Math.min(100, Math.round((used / DAILY_NEURONS) * 100))}%`, `About ${number(Math.round(used))} of ${number(DAILY_NEURONS)} neurons`],
    ["Questions today", number(stats.questionsToday), "All readers together"],
  ]
  return (
    <section aria-label="Health" className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        {tiles.map(([label, value, note]) => (
          <div key={label} className={`${CARD} p-4`}>
            <dt className="text-sm text-stone-600">{label}</dt>
            <dd className="mt-1 font-playfair text-2xl font-semibold text-stone-900">{value}</dd>
            <dd className="mt-1 text-xs text-stone-600">{note}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-wrap gap-2">
        {services.map((s) => <li key={s.name}><Pill tone={s.ready ? GREEN : AMBER}>{s.name}: {s.ready ? s.model : s.provider === "none" ? "off" : "not set up"}</Pill></li>)}
        <li><Pill tone={stats.lastSync?.finished ? GREEN : AMBER}>Library folder: {stats.lastSync ? <>checked <When at={stats.lastSync.at} time /></> : "never checked"}</Pill></li>
      </ul>
    </section>
  )
}

/** Everything that did not go as hoped, so nothing is skipped silently. */
function Attention({ books, stats, onChange }: { books: Book[]; stats: LibraryStats; onChange: () => Promise<void> }) {
  const failed = books.flatMap((b) => (newest(b)?.status === "failed" ? [{ book: b, error: newest(b)!.error }] : []))
  const skipped = (stats.lastSync?.report ?? []).filter((l) => ["duplicate", "unsupported", "missing"].includes(l.outcome) || (l.outcome === "failed" && !books.some((b) => b.source_path === l.file)))
  if (!failed.length && !skipped.length) return null
  return (
    <Section title="Needs attention">
      <ul className="space-y-3 text-sm text-stone-800">
        {failed.map(({ book, error }) => (
          <li key={book.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Pill tone={RED}>Failed</Pill> <strong>{book.title}</strong> <span className="break-words text-stone-600">{error}</span>
            <Action book={book} action={{ action: "retry" }} onChange={onChange}>Try again</Action>
          </li>
        ))}
        {skipped.map((l) => <li key={l.file}><Pill tone={AMBER}>{l.outcome === "duplicate" ? "Copy, not indexed" : l.outcome === "unsupported" ? "Not a book" : l.outcome === "missing" ? "File gone" : "Not added"}</Pill> <strong className="break-all">{l.file}</strong> <span className="text-stone-600">{l.note}</span></li>)}
      </ul>
    </Section>
  )
}

function Action({ book, action, confirm, tone = "plain", onChange, children }: { book: Book; action: BookAction | "delete"; confirm?: string; tone?: "plain" | "danger"; onChange: () => Promise<void>; children: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Failure>(null)
  const run = async () => {
    if (confirm && !window.confirm(confirm)) return
    setBusy(true)
    setError(null)
    try {
      if (action === "delete") await request(`/api/admin/books/${book.id}`, { method: "DELETE" })
      else await post(`/api/admin/books/${book.id}`, action)
      await onChange()
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Btn tone={tone} busy={busy} onClick={run} aria-label={`${children}: ${book.title}`}>{children}</Btn>
      {error && <span role="alert" className="basis-full text-sm text-red-800">{error.message}</span>}
    </>
  )
}

function BookRow({ book, onChange }: { book: Book; onChange: () => Promise<void> }) {
  const job = newest(book)
  const { ocrPages, ocrConfidence, unread: blank = [], unreadPages = 0 } = unread(book)
  const idle = !isActive(book)
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-stone-900">{book.title}</h3>
          <p className="text-sm text-stone-600">{book.author}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <State book={book} />
          <Pill tone={book.visibility === "public" ? GREEN : undefined}>{book.visibility === "public" ? "Everyone" : "Administrators only"}</Pill>
        </div>
      </div>
      <p className="mt-2 text-sm text-stone-700">
        {number(book.page_count)} pages, {number(book.chunk_count)} passages{book.subjects.length ? `. ${book.subjects.map(subjectName).join(", ")}` : ""}
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer py-1.5 text-sm font-medium text-amber-800">Details and changes</summary>
        <div className="mt-3 space-y-5">
          <dl className="grid gap-x-6 gap-y-1 text-sm text-stone-700 sm:grid-cols-[auto_1fr]">
            <dt className="font-medium">Source</dt><dd className="break-all">{book.source_path ? `Library folder: ${book.source_path}` : "Uploaded here"}{job?.file_size ? ` (${(job.file_size / 1024 / 1024).toFixed(1)} MB)` : ""}</dd>
            <dt className="font-medium">Search by meaning</dt><dd>{!job?.embedding_model || job.embedding_model === "none" ? "Not yet: found by words only" : job.embedding_model}</dd>
            {!!ocrPages && <><dt className="font-medium">Scanned pages</dt><dd>{number(ocrPages)}, read with {ocrConfidence}% confidence</dd></>}
            {unreadPages > 0 && <><dt className="font-medium">Pages without readable text</dt><dd>{unreadPages}: {blank.slice(0, 40).join(", ")}{unreadPages > 40 ? " and more" : ""}</dd></>}
            {job?.error && <><dt className="font-medium">Last message</dt><dd className="break-words">{job.error}</dd></>}
            <dt className="font-medium">Changed</dt><dd><When at={book.updated_at} time /></dd>
          </dl>
          <Details book={book} onChange={onChange} />
          <div className="flex flex-wrap gap-2">
            {book.active_ingestion_id && (book.status === "published" ? <Action book={book} action={{ action: "unpublish" }} onChange={onChange}>Switch off</Action> : <Action book={book} action={{ action: "publish" }} onChange={onChange}>Switch on</Action>)}
            {idle && job && <Action book={book} action={{ action: "reprocess" }} onChange={onChange}>Rebuild the index</Action>}
            {idle && job && <Action book={book} action={{ action: "reprocess", reread: true }} confirm={`Read all of "${book.title}" again? A scanned book can take an hour.`} onChange={onChange}>Read the file again</Action>}
            <Action book={book} action="delete" tone="danger" confirm={`Remove "${book.title}" with its text and index? This cannot be undone.${book.source_path ? " The original stays in the library folder; move it out as well, or the next check adds the book again." : ""}`} onChange={onChange}>Remove</Action>
          </div>
        </div>
      </details>
    </li>
  )
}

function Subjects({ value, onChange }: { value: Subject[]; onChange: (value: Subject[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-stone-800">Subjects</legend>
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {SUBJECT_LIST.map(([id, name]) => <Check key={id} checked={value.includes(id)} onChange={(on) => onChange(on ? [...value, id] : value.filter((s) => s !== id))}>{name}</Check>)}
      </div>
    </fieldset>
  )
}

function Details({ book, onChange }: { book: Book; onChange: () => Promise<void> }) {
  const [form, setForm] = useState({ title: book.title, author: book.author, rights: book.rights, subjects: book.subjects as Subject[], visibility: book.visibility })
  const [state, setState] = useState<"" | "busy" | "saved">("")
  const [error, setError] = useState<Failure>(null)
  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }))
    setState("")
  }
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (form.visibility === "public" && book.visibility !== "public" && !window.confirm(`Let everyone who is signed in read passages of "${form.title}" in answers? Do this only if you have the right to publish them.`)) return
    setState("busy")
    setError(null)
    try {
      await post(`/api/admin/books/${book.id}`, { action: "details", ...form })
      setState("saved")
      await onChange()
    } catch (e) {
      setState("")
      setError(explain(e))
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 rounded-xl bg-stone-50 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Title" required maxLength={300} value={form.title} onChange={(title) => set({ title })} />
        <TextField label="Author" required maxLength={300} value={form.author} onChange={(author) => set({ author })} />
      </div>
      <AreaField label="Right to use this text" hint="For example: public domain, or permission from the publisher with its date." rows={2} required maxLength={500} value={form.rights} onChange={(rights) => set({ rights })} />
      <Subjects value={form.subjects} onChange={(subjects) => set({ subjects })} />
      <SelectField label="Who can find it" className="max-w-xs" options={[["staff", "Administrators only"], ["public", "Everyone who is signed in"]]} value={form.visibility} onChange={(v) => set({ visibility: v as Book["visibility"] })} />
      <Problem error={error} />
      <div className="flex items-center gap-3">
        <Btn type="submit" busy={state === "busy"}>Save details</Btn>
        <span role="status" className="text-sm text-emerald-800">{state === "saved" && "Saved"}</span>
      </div>
    </form>
  )
}

function SourceSearch({ books }: { books: Book[] }) {
  const [question, setQuestion] = useState("")
  const [subject, setSubject] = useState("")
  const [bookId, setBookId] = useState("")
  const [found, setFound] = useState<BookPassage[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Failure>(null)
  const search = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setFound((await post<{ passages: BookPassage[] }>("/api/admin/books/search", { question, subject: subject || null, bookId: bookId || null })).passages)
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="Search the sources">
      <form onSubmit={search} className="grid items-end gap-4 lg:grid-cols-[2fr_1fr_1fr_auto]">
        <TextField label="Question or words" type="search" required minLength={2} maxLength={500} value={question} onChange={setQuestion} />
        <SelectField label="Subject" options={[["", "All subjects"], ...SUBJECT_LIST]} value={subject} onChange={setSubject} />
        <SelectField label="Book" options={[["", "All books"], ...books.map((b): [string, string] => [b.id, b.title])]} value={bookId} onChange={setBookId} />
        <Btn type="submit" busy={busy}>Search</Btn>
      </form>
      <div className="mt-4 space-y-3" aria-live="polite">
        <Problem error={error} />
        {found && !found.length && <p className="text-sm text-stone-600">Nothing found in these books.</p>}
        {found?.map((p, i) => (
          <article key={i} className="rounded-xl border border-stone-200 p-4">
            <h3 className="text-sm font-semibold text-stone-900">{[p.title, p.chapter, p.page].filter(Boolean).join(", ")}</h3>
            <p className="text-xs text-stone-600">{p.author}. Meaning {p.similarity.toFixed(2)}, words {p.keywordRank.toFixed(1)}</p>
            <p className="mt-2 max-h-56 overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed text-stone-800" tabIndex={0}>{p.text}</p>
          </article>
        ))}
      </div>
    </Section>
  )
}

const toSlug = (text: string) => text.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "")

function AddBook({ onChange }: { onChange: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null)
  const [form, setForm] = useState({ title: "", author: "", rights: "" })
  const [step, setStep] = useState("")
  const [done, setDone] = useState("")
  const [error, setError] = useState<Failure>(null)
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }))
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const target = event.currentTarget
    const fileKind = file?.name.split(".").pop()?.toLowerCase() ?? ""
    setDone("")
    if (!file || !(fileKind in BOOK_FILE_TYPES)) return setError({ message: "Choose a PDF, EPUB, Word (.docx) or text file." })
    if (file.size > MAX_BOOK_BYTES) return setError({ message: "Files can be up to 50 MB here. Put larger books in the library folder instead." })
    const slug = toSlug(form.title)
    if (!slug) return setError({ message: "Please write the title in Latin letters. You can change it after the book is added." })
    setError(null)
    try {
      setStep("Uploading…")
      const job = await post<{ bookId: string; ingestionId: string; uploadUrl: string; contentType: string }>("/api/admin/books", { ...form, slug, fileKind, fileSize: file.size })
      const uploaded = await fetch(job.uploadUrl, { method: "PUT", headers: { "content-type": job.contentType }, body: file })
      if (!uploaded.ok) throw new ApiError("The file couldn't be uploaded. Please try again.", uploaded.status)
      setStep("Adding to the queue…")
      await post(`/api/admin/books/${job.bookId}`, { action: "process", ingestionId: job.ingestionId })
      setDone(`${form.title} is waiting to be processed.`)
      setForm({ title: "", author: "", rights: "" })
      setFile(null)
      target.reset()
      await onChange()
    } catch (e) {
      setError(explain(e))
    } finally {
      setStep("")
    }
  }
  return (
    <Section title="Add a book">
      <form onSubmit={add} className="space-y-4">
        <TextField label="File" type="file" accept=".pdf,.epub,.docx,.txt" required hint="PDF, EPUB, Word or text, up to 50 MB. Larger books: use the library folder." onInput={(e) => setFile(e.currentTarget.files?.[0] ?? null)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Title" required maxLength={300} value={form.title} onChange={(title) => set({ title })} />
          <TextField label="Author" required maxLength={300} value={form.author} onChange={(author) => set({ author })} />
        </div>
        <TextField label="Right to use this text" required minLength={3} maxLength={500} hint="A book with the same title gets the new file instead of being added twice." value={form.rights} onChange={(rights) => set({ rights })} />
        <Problem error={error} />
        <div className="flex flex-wrap items-center gap-3">
          <Btn type="submit" busy={!!step}>Add the book</Btn>
          <span role="status" className="text-sm text-stone-700">{step || done}</span>
        </div>
        <p className="text-sm text-stone-600">Reading and indexing happen on the computer that runs the library program (<code>pnpm books work --watch</code>), not on the website. New books are for administrators only until you change that.</p>
      </form>
    </Section>
  )
}

function UsageTable({ stats }: { stats: LibraryStats }) {
  return (
    <Section title="AI use in the last seven days">
      {stats.usage.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="AI use per day">
          <table className="w-full min-w-[40rem] text-left text-sm text-stone-800">
            <thead><tr className="border-b border-stone-200 text-stone-600">{["Day", "Used for", "Model", "Calls", "Failed", "Tokens", "Neurons (about)"].map((h) => <th key={h} scope="col" className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {stats.usage.map((u) => {
                const cost = neurons(u)
                return (
                  <tr key={`${u.day}${u.provider}${u.model}${u.purpose}`} className="border-b border-stone-100">
                    <td className="py-2 pr-4">{u.day}</td><td className="pr-4">{{ embed: "Search by meaning", rerank: "Reranking", chat: "Answers" }[u.purpose] ?? u.purpose}</td><td className="pr-4">{u.model}</td>
                    <td className="pr-4">{number(u.calls)}</td><td className="pr-4">{number(u.failed)}</td><td className="pr-4">{number(u.input + u.output)}</td><td>{cost === null ? "unknown" : number(Math.round(cost))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-stone-600">No AI calls yet.</p>}
    </Section>
  )
}
