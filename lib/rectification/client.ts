import { z } from "zod"
import { eventSchema, type LifeEvent, type RectificationInput } from "@/lib/astro/rectification/schema"
import { METHOD_IDS } from "@/lib/astro/rectification/rules"
import { placeSchema } from "@/lib/astro/schema"
import type { RectificationResult } from "@/lib/astro/rectification/engine"
import type { AccountChart } from "@/lib/account/details"
import type { FullRectification, SavedRectification } from "@/lib/server/rectification"

export type { FullRectification, SavedRectification }

export class CallError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
/** The browser's calls. A failed call throws an Error whose message can be shown. */
async function call<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }).catch(() => null)
  if (!r) throw new CallError("Couldn't reach the server. Check your connection and try again.", 0)
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw new CallError(data?.error ?? "Something went wrong. Please try again.", r.status)
  return data as T
}
const one = (id: string) => `/api/rectification/reports/${encodeURIComponent(id)}`

export const calculate = (request: RectificationInput) => call<RectificationResult>("/api/rectification", "POST", request)
export const loadReports = () => call<{ reports: SavedRectification[] }>("/api/rectification/reports").then((r) => r.reports)
export const loadReport = (id: string) => call<FullRectification>(one(id))
export const saveReport = (request: RectificationInput, label: string) => call<{ saved: SavedRectification }>("/api/rectification/reports", "POST", { request, label, consent: true }).then((r) => r.saved)
export const deleteReport = (id: string) => call<{ ok: true }>(one(id), "DELETE")
export const confirmTime = (id: string, confirm: { date: string; time: string } | null) => call<{ saved: SavedRectification }>(one(id), "PATCH", { confirm }).then((r) => r.saved)
/** The signed-in person's own birth details, as saved with their account. */
export const ownBirth = () => call<{ charts: AccountChart[] }>("/api/account/charts").then((r) => r.charts.find((c) => c.isSelf)?.input ?? null)

/** What the wizard holds while it is being filled in. */
export const draftSchema = z.object({
  step: z.number().int().min(0).max(3),
  name: z.string().max(120),
  gender: z.enum(["male", "female", "other"]),
  date: z.string().max(10),
  place: placeSchema.nullable(),
  known: z.boolean(),
  time: z.string().max(8),
  minutes: z.number().int(),
  from: z.string().max(8),
  to: z.string().max(8),
  offset: z.string().max(12),
  events: z.array(eventSchema).max(40),
  methods: z.array(z.enum(METHOD_IDS)).min(1),
})
export type Draft = z.infer<typeof draftSchema>
export const EMPTY_DRAFT: Draft = { step: 0, name: "", gender: "male", date: "", place: null, known: true, time: "", minutes: 15, from: "00:00", to: "00:00", offset: "", events: [], methods: ["parashari"] }

/**
 * Life events are sensitive, so an unfinished form is kept in this tab only and is gone when the tab closes.
 * It is tied to whoever was signed in: another account in the same tab never sees it.
 */
const KEY = "kalyan-rectification"
export function keepDraft(draft: Draft, owner: string | null) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ owner, draft }))
  } catch {
    /* storage unavailable: the form still works */
  }
}
export function dropDraft() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}
export function readDraft(owner: string | null): Draft | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { owner: string | null; draft: unknown } | null
    // What a guest filled in goes along when they sign in.
    if (!kept || (kept.owner !== null && kept.owner !== owner)) return null
    return draftSchema.safeParse(kept.draft).data ?? null
  } catch {
    return null
  }
}

/** "+5:30", "-04:56:02" or "5" as minutes; undefined when empty, null when it can't be read. */
export function parseOffset(text: string): number | null | undefined {
  if (!text.trim()) return undefined
  const m = /^([+-])?(\d{1,2})(?::([0-5]\d))?(?::([0-5]\d))?$/.exec(text.trim().replace("−", "-"))
  if (!m) return null
  const minutes = Number(m[2]) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60
  return minutes > 840 ? null : m[1] === "-" ? -minutes : minutes
}

export function toRequest(d: Draft): RectificationInput {
  const offset = parseOffset(d.offset)
  return {
    birth: { name: d.name.trim(), gender: d.gender, date: d.date, place: d.place!, ...(typeof offset === "number" && { utcOffsetMinutes: offset }) },
    window: d.known ? { mode: "around", time: d.time, minutes: d.minutes } : { mode: "range", from: d.from, to: d.to },
    events: d.events,
    methods: METHOD_IDS.filter((m) => d.methods.includes(m)),
  }
}
export function toDraft(r: RectificationInput, step = 3): Draft {
  const { birth: b, window: w } = r
  const o = b.utcOffsetMinutes
  const s = Math.round(Math.abs(o ?? 0) * 60)
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0")
  return {
    ...EMPTY_DRAFT, step, name: b.name, gender: b.gender, date: b.date, place: b.place, events: r.events, methods: r.methods,
    offset: o === undefined ? "" : `${o < 0 ? "-" : "+"}${two(s / 3600)}:${two((s / 60) % 60)}${s % 60 ? `:${two(s % 60)}` : ""}`,
    ...(w.mode === "around" ? { known: true, time: w.time, minutes: w.minutes } : { known: false, from: w.from, to: w.to }),
  }
}
/** Newest day an event can have: today. */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
/** "Only the year" is stored as the middle of that year, kept between the birth and today. */
export const middleOfYear = (year: string, birth: string): LifeEvent["date"] => {
  const day = `${year.padStart(4, "0")}-07-02`
  return day < birth ? birth : day > today() ? today() : day
}
