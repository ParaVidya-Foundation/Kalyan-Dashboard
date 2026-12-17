import { CATEGORIES, entrySchema, type CategoryId, type Entry, type EntryInput } from "./types"
import { FAMILY_ENTRIES } from "./content/families"
import { CORE_ENTRIES } from "./content/core"
import { TECHNIQUE_ENTRIES } from "./content/techniques"
import { TIME_ENTRIES } from "./content/time"
import { buildMatcher, type TermMatcher } from "./autolink"

export * from "./types"
export { SOURCES, sourceById } from "./sources"

/** Every entry written in the repository, in no particular order. Validated in tests. */
export const RAW_ENTRIES: EntryInput[] = [...CORE_ENTRIES, ...FAMILY_ENTRIES, ...TECHNIQUE_ENTRIES, ...TIME_ENTRIES]

/** Parse entries, dropping (and reporting) any that fail the schema, so one bad edit can't break the page. */
export function parseEntries(raw: unknown[], onError?: (slug: string, message: string) => void): Entry[] {
  const out: Entry[] = []
  for (const r of raw) {
    const parsed = entrySchema.safeParse(r)
    if (parsed.success) out.push(parsed.data)
    else onError?.(String((r as { slug?: unknown })?.slug ?? "?"), parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "))
  }
  return out
}

export const ENTRIES: Entry[] = parseEntries(RAW_ENTRIES).sort((a, b) => a.term.localeCompare(b.term, "en"))

/** A library: entries by slug, with an alias index. Built once for the repo's entries, and again when admin overrides arrive. */
export type Library = {
  entries: Entry[]
  bySlug: Map<string, Entry>
  /** Normalised alias or term → slug. */
  byName: Map<string, string>
  /** Finds terms in plain text (see autolink.ts). */
  matcher: TermMatcher
}

export function buildLibrary(entries: Entry[]): Library {
  const sorted = [...entries].sort((a, b) => a.term.localeCompare(b.term, "en"))
  const bySlug = new Map(sorted.map((e) => [e.slug, e]))
  const byName = new Map<string, string>()
  for (const e of sorted) for (const name of [e.term, ...e.aliases]) if (!byName.has(fold(name))) byName.set(fold(name), e.slug)
  return { entries: sorted, bySlug, byName, matcher: buildMatcher(sorted) }
}

/** Repository entries overlaid with published overrides (same slug replaces, new slug adds, `hidden` removes). */
export function mergeOverrides(base: Entry[], overrides: { entry: Entry; hidden?: boolean }[]): Entry[] {
  const map = new Map(base.map((e) => [e.slug, e]))
  for (const { entry, hidden } of overrides) {
    if (hidden) map.delete(entry.slug)
    else map.set(entry.slug, entry)
  }
  return [...map.values()]
}

export const LIBRARY = buildLibrary(ENTRIES)
export const entryBySlug = (slug: string, lib: Library = LIBRARY) => lib.bySlug.get(slug)
export const categoryById = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!

// ---------------------------------------------------------------- inline links

export type Segment = { text: string } | { slug: string; label: string }

const LINK = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g

/** Split text into plain runs and `[[slug|label]]` links. The label defaults to the entry's term. */
export function parseLinks(text: string, lib: Library = LIBRARY): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(LINK)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) })
    const slug = m[1]
    out.push({ slug, label: m[2] ?? lib.bySlug.get(slug)?.term ?? slug })
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

/** Slugs linked from one piece of text. */
export const slugsIn = (text: string) => [...text.matchAll(LINK)].map((m) => m[1])

/** Every slug linked from an entry's text fields. */
export function linkedSlugs(e: Entry): string[] {
  const fields = [e.meaning, e.etymology, e.derivation, e.application, e.traditions, e.caution, ...e.examples]
  return [...new Set(fields.flatMap((f) => [...(f ?? "").matchAll(LINK)].map((m) => m[1])))]
}

/** Plain text with link markup removed, for search and meta descriptions. */
export const stripLinks = (text: string) => text.replace(LINK, (_, slug: string, label?: string) => label ?? LIBRARY.bySlug.get(slug)?.term ?? slug)

/** Entries that link to or list this one as related. */
export function backlinks(slug: string, lib: Library = LIBRARY): Entry[] {
  return lib.entries.filter((e) => e.slug !== slug && (e.related.includes(slug) || linkedSlugs(e).includes(slug)))
}

// ---------------------------------------------------------------- folding

/** Lower case, no diacritics, Sanskrit spelling variants merged (sh/s, aa/a, v/w, ee/i, oo/u). */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[ṣś]/g, "s")
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, " ")
    .replace(/sh/g, "s")
    // Aspirates written with or without h: th/t, dh/d, bh/b, ch/c (IAST c), and so on.
    .replace(/([kgcjtdpb])h/g, "$1")
    .replace(/w/g, "v")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
}

/** The first letter an entry is filed under in the A–Z index. */
export const letterOf = (e: Entry) => {
  const c = e.term.normalize("NFD").replace(/[̀-ͯ]/g, "")[0]?.toUpperCase() ?? "#"
  return /[A-Z]/.test(c) ? c : "#"
}
