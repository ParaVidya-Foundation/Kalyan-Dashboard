import { z } from "zod"
import { DIGITS, EXTRAS, type Digit } from "./lo-shu"

/**
 * The interpretation content. The built-in content is in lib/numerology/content; an editor's published
 * change to an item (table numerology_content) replaces the built-in item with the same kind and key.
 * Both pass these schemas. Nothing here takes part in the calculation, except a method's `adds` and a
 * line's three numbers, which are handed to the engine and shown in every report.
 */
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lower-case words joined by hyphens").max(60)
const line = z.string().trim().min(3).max(400)
const text = z.string().trim().min(3).max(1500)
const digit = z.union(DIGITS.map((n) => z.literal(n)) as unknown as [z.ZodLiteral<Digit>, z.ZodLiteral<Digit>, ...z.ZodLiteral<Digit>[]])
const digits = z.array(digit).max(9)
const sources = z.array(slug).min(1).max(8)

/** When an item applies. Everything given must hold; an empty condition is refused, so no text is shown to everybody by accident. */
export const conditionSchema = z
  .strictObject({
    present: digits.optional(),
    missing: digits.optional(),
    repeated: digits.optional(),
    /** Lines with all three numbers, and lines with none. */
    complete: z.array(slug).max(8).optional(),
    empty: z.array(slug).max(8).optional(),
    /** Any of these as the Driver, or as the Conductor. */
    driver: digits.optional(),
    conductor: digits.optional(),
  })
  .refine((c) => Object.values(c).some((v) => v && v.length), "Give at least one condition.")
export type Condition = z.infer<typeof conditionSchema>

export const SECTIONS = ["personality", "career", "relationships", "money", "learning"] as const
export type SectionId = (typeof SECTIONS)[number]

export const KINDS = {
  source: z.strictObject({ id: slug, title: line, url: z.url({ protocol: /^https$/ }).optional(), note: text }),
  method: z.strictObject({
    id: slug,
    version: z.number().int().min(1).max(999),
    name: line,
    summary: text,
    adds: z.array(z.enum(EXTRAS)).max(2),
    rules: z.array(line).min(1).max(10),
    enabled: z.boolean(),
    sources,
  }),
  number: z.strictObject({
    id: slug,
    n: digit,
    name: line,
    /** A short phrase that fits after "your sense of": used when patterns are combined. */
    essence: line,
    position: text,
    meaning: text,
    tendencies: text,
    strengths: z.array(line).min(1).max(6),
    challenges: z.array(line).min(1).max(6),
    behaviour: text,
    career: text,
    relationships: text,
    practical: text,
    single: text,
    repeated: z.strictObject({ two: text, three: text, many: text, imbalance: text, constructive: text }),
    missing: z.strictObject({ meaning: text, challenge: text, growth: text, habits: z.array(line).min(1).max(5) }),
    development: text,
    practice: z.strictObject({ exercise: text, question: text, work: text, talk: text }),
    sources,
  }),
  plane: z.strictObject({
    id: slug,
    name: line,
    numbers: z.tuple([digit, digit, digit]).refine((n) => new Set(n).size === 3, "Three different numbers."),
    theme: line,
    meaning: text,
    complete: text,
    partial: text,
    empty: text,
    strengths: line,
    challenges: line,
    suggestion: text,
    sources,
  }),
  aspect: z.strictObject({
    id: slug,
    section: z.enum(SECTIONS),
    order: z.number().int().min(0).max(99),
    title: line,
    /** The numbers read for this theme, and what is said for each state of each. */
    readings: z.array(z.strictObject({ n: digit, present: text, repeated: text, missing: text })).min(1).max(3),
    sources,
  }),
  combination: z.strictObject({ id: slug, title: line, when: conditionSchema, text, sources }),
  /** Sentences of the combined reading. `{name}` marks a result put in by lib/numerology/report.ts. */
  template: z.strictObject({ id: slug, text }),
  recommendation: z.strictObject({ id: slug, title: line, when: conditionSchema, text, sources }),
  /** Traditional beliefs, always shown under a notice that says so. */
  remedy: z.strictObject({ id: slug, title: line, when: conditionSchema, text, tradition: line, sources }),
} as const

export type Kind = keyof typeof KINDS
export const KIND_IDS = Object.keys(KINDS) as Kind[]
export type Item<K extends Kind> = z.infer<(typeof KINDS)[K]>
export type NumberItem = Item<"number">
export type PlaneItem = Item<"plane">
export type MethodItem = Item<"method">
export type Content = { version: string } & { [K in Kind]: Item<K>[] }

/** An editor's published change, laid over the built-in content. */
export type Override = { kind: string; key: string; data: unknown; hidden: boolean }

/** Items every report needs: they can be edited, never removed. */
const REQUIRED = new Set<Kind>(["number", "plane", "template"])
export const canHide = (kind: Kind) => !REQUIRED.has(kind)

/** A change that doesn't fit is left out, and the built-in item is used. */
export function mergeContent(base: Content, overrides: readonly Override[], version = base.version): Content {
  const out = { ...base, version } as Content
  for (const kind of KIND_IDS) {
    const items = new Map((base[kind] as { id: string }[]).map((i) => [i.id, i]))
    for (const o of overrides) {
      if (o.kind !== kind) continue
      if (o.hidden) {
        if (canHide(kind)) items.delete(o.key)
        continue
      }
      const parsed = KINDS[kind].safeParse(o.data)
      if (parsed.success && parsed.data.id === o.key) items.set(o.key, parsed.data)
    }
    ;(out as Record<Kind, unknown>)[kind] = [...items.values()]
  }
  // Nine numbers, each once, and at least one method: otherwise there is no report to show.
  if (new Set(out.number.map((n) => n.n)).size !== 9 || out.number.length !== 9) out.number = base.number
  if (!out.method.some((m) => m.enabled)) out.method = base.method
  return out
}
