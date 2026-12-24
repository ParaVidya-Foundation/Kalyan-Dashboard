/**
 * Additions and corrections to entries written elsewhere, by slug. Kept apart from the entries so
 * that generated families can be enriched one by one. A field given here replaces the entry's own,
 * except `related` (joined) and `facts` (joined by label).
 */
import type { EntryInput } from "../../types"
import { CORE_ENRICHMENT } from "./core"
import { FAMILY_ENRICHMENT } from "./families"
import { DROP_ALIASES } from "./aliases"

export type Enrichment = Record<string, Partial<Omit<EntryInput, "slug">>>

export const ENRICHMENT: Enrichment = { ...FAMILY_ENRICHMENT, ...CORE_ENRICHMENT }

export function enrich(entries: EntryInput[], extra: Enrichment): EntryInput[] {
  return entries.map((e) => {
    const x = extra[e.slug] ?? {}
    const labels = new Set((x.facts ?? []).map(([l]) => l))
    const drop = new Set(DROP_ALIASES[e.slug] ?? [])
    return {
      ...e,
      ...x,
      aliases: (x.aliases ?? e.aliases ?? []).filter((a) => !drop.has(a)),
      related: [...new Set([...(e.related ?? []), ...(x.related ?? [])])].filter((s) => s !== e.slug),
      facts: [...(e.facts ?? []).filter(([l]) => !labels.has(l)), ...(x.facts ?? [])],
    }
  })
}
