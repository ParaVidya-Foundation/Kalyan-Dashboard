import "server-only"
import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { scriptureSearchForm, soundsOf, splitText, splitVerse, toIast } from "@/lib/scripture/sanskrit"
import { createSupabaseAdminClient } from "../admin"
import { embedPassages } from "../books/embed"
import { embedderId, ProviderError, selectEmbedder } from "../books/providers"
import type { Json } from "../database.types"
import { EDITIONS, editionRow, LINKS, sourceRows, workRows, type Edition } from "./catalog"
import type { ReadFile, SourceFile, SourcePassage } from "./connectors/types"

/** Loading the texts of the catalogue. Run by `pnpm scripture`; a stopped run continues where it was. */

const fail = (what: string, error: { code?: string; message?: string }) => new Error(`${what}: ${error.code ?? ""} ${error.message ?? ""}`)
const MAX_FILE = 64 * 1024 * 1024

/**
 * Reads the files of the catalogue. Each is kept in `folder` (not in git) and must have the recorded
 * fingerprint: a file that changed at the source is refused until somebody has looked at it.
 */
export function fileReader(folder: string): ReadFile {
  const open = new Map<string, Promise<string>>()
  const read = async ({ url, sha256, clean }: SourceFile) => {
    const place = path.join(folder, sha256)
    const kept = await readFile(place).catch(() => null)
    if (kept && fingerprint(kept) === sha256) return kept.toString("utf8")
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(120_000), headers: { "user-agent": "scripture-import/1.0" } })
        if (!response.ok) throw Object.assign(new Error(`${url} answered ${response.status}`), { again: response.status === 429 || response.status >= 500 })
        const raw = Buffer.from(await response.arrayBuffer())
        if (raw.length > MAX_FILE) throw Object.assign(new Error(`${url} is larger than expected`), { again: false })
        const bytes = clean ? Buffer.from(clean(raw.toString("utf8"))) : raw
        if (fingerprint(bytes) !== sha256) throw Object.assign(new Error(`${url} has changed since it was checked. Look at the new file, then update its fingerprint in the catalogue.`), { again: false })
        await mkdir(folder, { recursive: true })
        await writeFile(place, bytes)
        return bytes.toString("utf8")
      } catch (error) {
        if ((error as { again?: boolean }).again === false || attempt === 3) throw error
        await wait(attempt * 5000)
      }
    }
  }
  return (file) => {
    const known = open.get(file.sha256) ?? read(file)
    open.set(file.sha256, known)
    return known
  }
}
const fingerprint = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

export type PassageRow = { ordinal: number; chapter: number; address: string; part: number; verses: string[]; page: string | null; content: string; roman: string | null; sounds: string | null; search: string }

/** Rows for the database. The words of the source are not changed; long comments are cut at sentences. */
export function toRows(edition: Pick<Edition, "kind" | "language">, passages: SourcePassage[]): PassageRow[] {
  const seen = new Set<string>()
  const rows: PassageRow[] = []
  for (const p of passages) {
    if (seen.has(p.address)) throw new Error(`${p.address} appears twice`)
    seen.add(p.address)
    const parts = edition.kind === "text" ? [p.content] : p.verse ? splitVerse(p.content) : splitText(p.content)
    let from = 0
    parts.forEach((content, part) => {
      const at = Math.max(from, p.content.indexOf(content.slice(0, 40), from))
      from = at + content.length
      const pageAt = (position: number) => p.pages?.findLast((x) => x.at <= position)?.page
      const [first, last] = [pageAt(at), pageAt(from - 1)]
      const roman = edition.language === "sa" && edition.kind === "text" ? toIast(content) : null
      rows.push({
        ordinal: rows.length, chapter: p.chapter, address: p.address, part, verses: p.verses, page: first ? (last && last !== first ? `${first}-${last}` : first) : null, content, roman,
        sounds: edition.kind === "text" ? soundsOf(content) : null, search: scriptureSearchForm(content),
      })
    })
  }
  return rows
}

export type Loaded = { edition: string; outcome: "loaded" | "unchanged" | "failed"; passages: number; warnings: string[]; message?: string }

/** Copy the catalogue and load every edition whose files or reader changed. One failure does not stop the others. */
export async function syncScriptures({ folder, only, force = false, log = () => {} }: { folder: string; only?: string; force?: boolean; log?: (line: string) => void }): Promise<Loaded[]> {
  const db = createSupabaseAdminClient()
  const sources = await db.from("scripture_sources").upsert(sourceRows())
  if (sources.error) throw fail("Sources not saved", sources.error)
  const works = await db.from("scripture_works").upsert(workRows())
  if (works.error) throw fail("Works not saved", works.error)

  const read = fileReader(folder)
  const known = await db.from("scripture_editions").select("key, version, passage_count")
  if (known.error) throw fail("Editions not read", known.error)
  const results: Loaded[] = []
  for (const [key, edition] of Object.entries(EDITIONS)) {
    if (only && key !== only) continue
    const old = known.data.find((e) => e.key === key)
    // Who may see an edition is decided once by the catalogue and then by administrators.
    const saved = await db.from("scripture_editions").upsert({ ...editionRow(key, edition), ...(old ? {} : { visibility: edition.public ? ("public" as const) : ("staff" as const) }) })
    if (saved.error) throw fail(`${key} not saved`, saved.error)
    try {
      const { passages, warnings } = await edition.load(read)
      const rows = toRows(edition, passages)
      const version = createHash("sha256").update(JSON.stringify(rows)).digest("hex")
      if (old?.version === version && !force) {
        results.push({ edition: key, outcome: "unchanged", passages: old.passage_count, warnings })
        continue
      }
      const run = randomUUID()
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await db.rpc("scripture_passages_put", { p_edition: key, p_run: run, p_rows: rows.slice(i, i + 200) as unknown as Json })
        if (error) throw fail("Passages not saved", error)
      }
      const { error } = await db.rpc("scripture_edition_finish", { p_edition: key, p_run: run, p_version: version, p_warnings: warnings, p_force: force })
      if (error) throw fail("Not finished", error)
      results.push({ edition: key, outcome: "loaded", passages: rows.length, warnings })
      log(`${key}: ${rows.length} passages`)
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 900)
      await db.from("scripture_editions").update({ error: message }).eq("key", key)
      results.push({ edition: key, outcome: "failed", passages: old?.passage_count ?? 0, warnings: [], message })
      log(`${key}: FAILED ${message}`)
    }
  }
  if (!only) {
    for (const { work, source, file, load } of LINKS) {
      const rows = load(await read(file)).map((l) => ({ work, verse: l.verse, to_work: l.toWork, to_verse: l.toVerse, basis: l.basis, source }))
      const { error } = await db.from("scripture_links").upsert(rows)
      if (error) throw fail("Links not saved", error)
    }
  }
  return results
}

/**
 * Vectors for passages that have none yet. The Sanskrit verses themselves are found by words and by
 * their translation, so they get none. Stops quietly when the free daily quota is used up.
 */
export async function embedScriptures(log: (line: string) => void = () => {}): Promise<{ added: number; waiting: number; stopped: string | null }> {
  const embedder = selectEmbedder()
  if (!embedder) return { added: 0, waiting: 0, stopped: "No embedding service is set up." }
  const db = createSupabaseAdminClient()
  const editions = await db.from("scripture_editions").select("key, kind, visibility").neq("kind", "text")
  if (editions.error) throw fail("Editions not read", editions.error)
  let added = 0
  // Public texts first: with a small daily quota they matter most.
  for (const { key } of editions.data.sort((a, b) => Number(b.visibility === "public") - Number(a.visibility === "public"))) {
    const started = await db.rpc("scripture_vectors_start", { p_edition: key, p_model: embedderId(embedder) })
    if (started.error) throw fail("Vectors not started", started.error)
    for (;;) {
      const next = await db.from("scripture_passages").select("id, address, content").eq("edition", key).is("embedding", null).order("id").limit(embedder.batch)
      if (next.error) throw fail("Passages not read", next.error)
      if (!next.data.length) break
      try {
        const vectors = await embedPassages(embedder, next.data.map((p) => p.content))
        const { error } = await db.rpc("scripture_vectors_put", { p_rows: next.data.map((p, i) => ({ id: p.id, embedding: vectors[i] })) })
        if (error) throw fail("Vectors not saved", error)
        added += vectors.length
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error
        const waiting = (await db.rpc("scripture_stats")).data?.filter((s) => editions.data.some((e) => e.key === s.edition)).reduce((n, s) => n + s.passages - s.vectors, 0) ?? 0
        return { added, waiting, stopped: error.message }
      }
    }
    log(`${key}: vectors complete`)
  }
  return { added, waiting: 0, stopped: null }
}
