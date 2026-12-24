import type { CategoryId, EntryInput, Level, Reference, RefKind } from "../types"

/** A reference whose locator has not been checked against a copy yet (the default for new entries). */
export const ref = (source: string, note?: string, chapter?: string, kind: RefKind = "classical"): Reference => ({ source, kind, chapter, note, checked: false })
/**
 * A reference whose chapter and verse were compared with a copy of the cited edition. Only use it
 * for a locator that has actually been looked up; everything else is `ref`.
 */
export const at = (source: string, chapter: string, verse: string | undefined, note?: string, kind: RefKind = "classical"): Reference => ({ source, kind, chapter, verse, note, checked: true })
/** The same for the Santhanam edition of BPHS, by chapter and verse number. */
export const bphs = (chapter: number, verse: string | undefined, note?: string): Reference => at("bphs", `Ch. ${chapter}`, verse, note)
export const modern = (source: string, note?: string): Reference => ref(source, note, undefined, "modern")
export const kalyan = (note: string): Reference => ref("kalyan-conventions", note, undefined, "modern")
export const mw = (note = "Meaning of the word."): Reference => ref("monier-williams", note, undefined, "modern")
/** Textbooks, by the chapter that treats the point (each was looked up). */
export const rao = (chapter: string, note?: string): Reference => at("rao-integrated", chapter, undefined, note, "modern")
export const charak = (chapter: string, note?: string): Reference => at("charak-elements", chapter, undefined, note, "modern")
export const raman300 = (combination: string, note?: string): Reference => ({ source: "raman-300", kind: "modern", chapter: `Combination ${combination}`, note, checked: true })
/** The same book, for combinations on pages missing from the copy consulted (pp. 68–87, 94–95): number from its contents list only. */
export const raman300List = (combination: string, note?: string): Reference => ({ ...raman300(combination, note), checked: false })

/** The parts most entries share, in reading order; everything else goes in `more`. */
export const entry = (
  category: CategoryId, level: Level, slug: string, term: string, devanagari: string | undefined, iast: string | undefined, english: string | undefined,
  short: string, meaning: string, references: Reference[], more: Partial<EntryInput> = {},
): EntryInput => ({ slug, term, devanagari, iast, english, category, level, short, meaning, references, ...more })
