// @vitest-environment node
import { cp, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { docx, LANTERN_BOOK, textPdf } from "@/test/support/book-files"
import { startFakeOllama } from "@/test/support/book-fakes"
import { startLocalSupabase } from "@/test/support/local-supabase"

/** The library folder against a real Postgres: what is queued, and what is left alone. */
vi.setConfig({ testTimeout: 60_000 })
let local: Awaited<ReturnType<typeof startLocalSupabase>>
let ollama: Awaited<ReturnType<typeof startFakeOllama>>
let dir: string
const file = (name: string) => path.join(dir, name)
const sync = async (options = {}) => {
  const { syncLibrary } = await import("../ingest/sync")
  return Object.fromEntries((await syncLibrary(options)).map((l) => [l.file, l.outcome]))
}
const work = async () => {
  const { runNextJob } = await import("../ingest/worker")
  let n = 0
  for (let r = await runNextJob(); r; r = await runNextJob()) n++
  return n
}
const search = async (question: string) => (await (await import("../knowledge")).searchBooks({ question, staff: true, limit: 3 })).map((p) => p.title)
const bells = (word: string) => docx([{ text: "Copper bells", style: "Heading1" }, { text: `The copper bell is polished with ${word} each winter by the youngest student of the house.` }])

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "kalyan-library-"))
  local = await startLocalSupabase()
  ollama = await startFakeOllama()
  for (const [name, value] of Object.entries({ ...local.env, BOOK_EMBED_PROVIDER: "ollama", OLLAMA_BASE_URL: ollama.url, BOOK_LIBRARY_DIR: dir })) vi.stubEnv(name, value)
  await writeFile(file("Lantern.pdf"), textPdf(LANTERN_BOOK))
  await writeFile(file("bells.docx"), bells("sand"))
  await writeFile(file("cover.psd"), "picture")
  await writeFile(file("books.json"), JSON.stringify({ "Lantern.pdf": { slug: "lantern", title: "The Lantern Primer", author: "A. Writer", subjects: ["remedies"] } }))
}, 120_000)
afterAll(async () => {
  vi.unstubAllEnvs()
  ollama?.close()
  await local?.close()
  if (dir) await rm(dir, { recursive: true })
})

describe("library folder", () => {
  it("only says what it would do on a dry run", async () => {
    expect(await sync({ dryRun: true })).toEqual({ "Lantern.pdf": "new", "bells.docx": "new", "cover.psd": "unsupported" })
    expect((await local.pg.query("select 1 from public.books")).rows).toHaveLength(0)
  })
  it("indexes new files, reports the rest, and does nothing the second time", async () => {
    expect(await sync()).toEqual({ "Lantern.pdf": "new", "bells.docx": "new", "cover.psd": "unsupported" })
    expect(await sync()).toMatchObject({ "Lantern.pdf": "waiting" })
    expect(await work()).toBe(2)
    expect(await sync()).toEqual({ "Lantern.pdf": "unchanged", "bells.docx": "unchanged", "cover.psd": "unsupported" })
    expect(await work()).toBe(0)
    const { rows } = await local.pg.query("select slug, title, author, visibility, subjects, source_path from public.books order by slug")
    expect(rows).toEqual([
      { slug: "bells", title: "bells", author: "Unknown author", visibility: "staff", subjects: [], source_path: "bells.docx" },
      { slug: "lantern", title: "The Lantern Primer", author: "A. Writer", visibility: "staff", subjects: ["remedies"], source_path: "Lantern.pdf" },
    ])
    expect(await search("When must the blue lantern be lit?")).toContain("The Lantern Primer")
    // The files themselves stay on this computer.
    expect(local.files.size).toBe(0)
  })
  it("does not index a copy, wherever it is", async () => {
    await cp(file("Lantern.pdf"), file("A copy.pdf"))
    expect(await sync()).toMatchObject({ "A copy.pdf": "duplicate", "Lantern.pdf": "unchanged" })
    await rm(file("A copy.pdf"))
  })
  it("recognises a renamed file without reading it again", async () => {
    await rename(file("bells.docx"), file("Bell notes.docx"))
    expect(await sync()).toMatchObject({ "Bell notes.docx": "moved" })
    expect(await work()).toBe(0)
    expect(await search("copper bell polished")).toContain("bells")
  })
  it("processes only what changed, and keeps the old text until then", async () => {
    await writeFile(file("Bell notes.docx"), bells("lemon"))
    expect(await sync()).toMatchObject({ "Bell notes.docx": "changed", "Lantern.pdf": "unchanged" })
    expect(await search("copper bell polished")).toContain("bells")
    expect(await work()).toBe(1)
    const { rows } = await local.pg.query<{ content: string }>("select c.content from public.book_chunks c join public.books b on b.active_ingestion_id = c.ingestion_id where b.slug = 'bells'")
    expect(rows.map((r) => r.content).join()).toMatch(/lemon/)
    expect(rows.map((r) => r.content).join()).not.toMatch(/sand/)
  })
  it("hides a book whose file is gone, and shows it again when it is back", async () => {
    await rename(file("Bell notes.docx"), file(".hidden"))
    expect(await sync()).toMatchObject({ "Bell notes.docx": "missing" })
    expect(await search("copper bell polished")).not.toContain("bells")
    await rename(file(".hidden"), file("Bell notes.docx"))
    expect(await sync()).toMatchObject({ "Bell notes.docx": "returned" })
    expect(await work()).toBe(0)
    expect(await search("copper bell polished")).toContain("bells")
  })
  it("changes nothing when the folder is suddenly empty", async () => {
    const empty = await mkdtemp(path.join(tmpdir(), "kalyan-empty-"))
    vi.stubEnv("BOOK_LIBRARY_DIR", empty)
    await expect(sync()).rejects.toThrow(/Nothing was changed/)
    vi.stubEnv("BOOK_LIBRARY_DIR", path.join(empty, "nowhere"))
    await expect(sync()).rejects.toThrow(/does not exist/)
    vi.stubEnv("BOOK_LIBRARY_DIR", dir)
    await rm(empty, { recursive: true })
    expect(await search("copper bell polished")).toContain("bells")
  })
  it("keeps a damaged file in the list of failures until it is tried again or replaced", async () => {
    await writeFile(file("broken.pdf"), "%PDF-1.7 not really")
    expect(await sync()).toMatchObject({ "broken.pdf": "new" })
    await work()
    expect(await sync()).toMatchObject({ "broken.pdf": "failed", "Lantern.pdf": "unchanged" })
    expect(await sync({ retry: true })).toMatchObject({ "broken.pdf": "retried" })
    await work()
    await writeFile(file("broken.pdf"), textPdf(LANTERN_BOOK.slice(0, 5)))
    expect(await sync()).toMatchObject({ "broken.pdf": "changed" })
    expect(await work()).toBe(1)
    expect(await sync()).toMatchObject({ "broken.pdf": "unchanged" })
    await rm(file("broken.pdf"))
    expect(await sync({ prune: true })).toMatchObject({ "broken.pdf": "removed" })
    expect((await local.pg.query("select 1 from public.books where slug = 'broken'")).rows).toHaveLength(0)
  })
  it("uses a new chapter list without reading the file again", async () => {
    const settings = { "Lantern.pdf": { outline: [{ page: 1, title: "Before the lanterns" }, { page: 6, title: "The second half" }] } }
    await writeFile(file("books.json"), JSON.stringify(settings))
    expect(await sync()).toMatchObject({ "Lantern.pdf": "settings" })
    // Not even the file is needed: the pages are in the database.
    vi.stubEnv("BOOK_LIBRARY_DIR", tmpdir())
    expect(await work()).toBe(1)
    vi.stubEnv("BOOK_LIBRARY_DIR", dir)
    const { rows } = await local.pg.query("select distinct c.chapter from public.book_chunks c join public.books b on b.active_ingestion_id = c.ingestion_id where b.slug = 'lantern' order by 1")
    expect(rows).toEqual([{ chapter: "Before the lanterns" }, { chapter: "The second half" }])
    expect(await sync()).toMatchObject({ "Lantern.pdf": "unchanged" })
  })
  it("refuses a settings file with a mistake", async () => {
    await writeFile(file("books.json"), JSON.stringify({ "Lantern.pdf": { subjects: ["cooking"] } }))
    await expect(sync()).rejects.toThrow(/books\.json/)
  })
  it("keeps a report of each run for administrators", async () => {
    const { libraryStats } = await import("../library")
    const stats = await libraryStats()
    expect(stats).toMatchObject({ passages: expect.any(Number), jobs: { done: expect.any(Number) }, lastSync: { finished: expect.any(String) } })
    expect(stats.vectors).toBe(stats.passages)
    expect(stats.lastSync!.report).toContainEqual({ file: "cover.psd", outcome: "unsupported", note: expect.stringContaining(".psd") })
    expect(stats.usage[0]).toMatchObject({ provider: "ollama", purpose: "embed", failed: 0 })
  })
})
