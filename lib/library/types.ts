import { z } from "zod"
import { CATEGORIES, type CategoryId } from "./categories"

/**
 * The knowledge library's content schema. Entries live in lib/library/content/ (reviewed in git)
 * and, once the migration is applied, in the `library_entries` table (edited by admins). Both are
 * validated with this schema, so the two can never disagree about shape.
 *
 * Inline markup in every text field: `[[slug]]` or `[[slug|label]]` links to another entry and
 * shows its infotip. Paragraphs are separated by a blank line. Nothing else is interpreted.
 */

export { CATEGORIES, type CategoryId } from "./categories"
const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]]

export const LEVELS = ["beginner", "intermediate", "advanced"] as const
export type Level = (typeof LEVELS)[number]

/**
 * How far an entry has been checked.
 *  - `reviewed`: an astrologer has checked it against the cited sources.
 *  - `draft`: written from standard references, not yet reviewed. The default.
 *  - `uncertain`: traditions disagree or a point could not be confirmed; the entry says which.
 */
export const STATUSES = ["reviewed", "draft", "uncertain"] as const
export type EntryStatus = (typeof STATUSES)[number]

/** Where a statement comes from. Shown as a badge so classical rules and modern practice never blur. */
export const REF_KINDS = ["classical", "commentary", "modern", "tradition"] as const
export type RefKind = (typeof REF_KINDS)[number]

export const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase words joined by hyphens").max(80)

export const referenceSchema = z.object({
  /** An id from lib/library/sources.ts. */
  source: slugSchema,
  kind: z.enum(REF_KINDS),
  /** Chapter, adhyaya or section as the cited edition names it. */
  chapter: z.string().max(120).optional(),
  /** Verse (shloka), sutra or page. */
  verse: z.string().max(60).optional(),
  /** What the source says on this point, in our own words. Never a quotation of a modern translation. */
  note: z.string().max(400).optional(),
  /**
   * True only once someone has checked the chapter/verse against a copy of the cited edition.
   * Unchecked locators are shown as "not yet checked".
   */
  checked: z.boolean().default(false),
})
export type Reference = z.infer<typeof referenceSchema>

const text = (max: number) => z.string().trim().min(1).max(max)

export const entrySchema = z.object({
  slug: slugSchema,
  /** The heading: usual transliteration without diacritics, e.g. "Navamsha". */
  term: text(80),
  /** Devanagari, only where the spelling is standard. */
  devanagari: z.string().max(80).optional(),
  /** IAST transliteration, e.g. "navāṃśa". */
  iast: z.string().max(80).optional(),
  /** English rendering, e.g. "ninth division". */
  english: z.string().max(120).optional(),
  category: z.enum(CATEGORY_IDS),
  level: z.enum(LEVELS).default("beginner"),
  status: z.enum(STATUSES).default("draft"),
  /** Other spellings and names, found by search, e.g. "Navamsa", "D9". */
  aliases: z.array(z.string().max(80)).default([]),
  tags: z.array(z.string().max(40)).default([]),
  /** The infotip: one or two plain sentences for a beginner. No links. */
  short: text(240),
  /** What it is. */
  meaning: text(4000),
  /** Sanskrit origin: the root and its sense, only where standard dictionaries agree. */
  etymology: z.string().max(1200).optional(),
  /** How it is calculated or derived. */
  derivation: z.string().max(3000).optional(),
  /** How astrologers use it. */
  application: z.string().max(3000).optional(),
  /** Worked examples. Illustrative positions, never a real person's chart. */
  examples: z.array(z.string().max(1200)).default([]),
  /** The conditions or rules, one per item, as the cited texts give them. */
  rules: z.array(z.string().max(700)).default([]),
  /** Where named schools or texts give different answers, side by side. */
  schools: z.array(z.object({ school: text(80), view: text(700) })).default([]),
  /** Where schools or texts differ, when prose says it better than `schools`. */
  traditions: z.string().max(2000).optional(),
  /** Points that are disputed or unconfirmed, said plainly. */
  caution: z.string().max(1200).optional(),
  related: z.array(slugSchema).default([]),
  references: z.array(referenceSchema).default([]),
  /** A Kalyan page that calculates this, e.g. "/charts/d9". */
  tool: z.string().regex(/^\/[A-Za-z0-9/_-]*$/).optional(),
  /** Simple facts shown as a table: [label, value]. */
  facts: z.array(z.tuple([z.string().max(60), z.string().max(200)])).default([]),
})

export type EntryInput = z.input<typeof entrySchema>
export type Entry = z.output<typeof entrySchema>

export type Source = {
  id: string
  title: string
  /** Author or attributed author, as tradition names them. */
  author: string
  /** Approximate period, worded with the uncertainty scholars give it. */
  period?: string
  kind: "classical" | "commentary" | "modern"
  /** The edition or translation chapter numbers refer to, when one is meant. */
  edition?: string
  note?: string
  /** The library entry about this text. */
  entry?: string
}
