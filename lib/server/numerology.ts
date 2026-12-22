import "server-only"
import { randomUUID } from "node:crypto"
import { cache } from "react"
import { z } from "zod"
import { BUILT_IN } from "@/lib/numerology/content"
import { LoShuInputError, parseBirthDate } from "@/lib/numerology/lo-shu"
import { buildReport, type Report } from "@/lib/numerology/report"
import { withoutDate } from "@/lib/numerology/share"
import { canHide, KIND_IDS, KINDS, mergeContent, type Content, type Kind } from "@/lib/numerology/types"
import { createSupabaseAdminClient } from "./admin"
import type { Json } from "./database.types"
import { isSupabaseConfigured } from "./env"
import { getSessionUser, type SessionUser } from "./session"
import { createSupabaseServerClient } from "./supabase"

/**
 * The Lo Shu grid on the server: published content, saved reports and the editors' changes
 * (supabase/migrations/20261224100000_numerology.sql). Birth dates are never logged.
 */
export class NumerologyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
const DOWN = "Saved reports aren't available at the moment. Your grid still works."

// ---------------------------------------------------------------- content
/** What readers get. Never throws: without a database, or before its migration, the built-in content is used. */
export const publishedContent = cache(async (): Promise<Content> => {
  if (!isSupabaseConfigured()) return BUILT_IN
  try {
    const db = createSupabaseAdminClient()
    const [items, last] = await Promise.all([
      db.from("numerology_content").select("kind, key, published, hidden"),
      db.from("numerology_content_revisions").select("id").neq("action", "draft").order("id", { ascending: false }).limit(1),
    ])
    if (items.error || last.error) return BUILT_IN
    const live = items.data.filter((i) => i.hidden || i.published)
    return mergeContent(BUILT_IN, live.map((i) => ({ kind: i.kind, key: i.key, data: i.published, hidden: i.hidden })), last.data[0] ? `${BUILT_IN.version}+r${last.data[0].id}` : BUILT_IN.version)
  } catch {
    return BUILT_IN
  }
})

/** The signed-in user if they may edit the content (`numerology.manage`), else null. */
export async function getNumerologyEditor(): Promise<SessionUser | null> {
  const user = await getSessionUser()
  if (user?.status !== "active") return null
  const { data } = await (await createSupabaseServerClient()).from("role_permissions").select("role").eq("permission", "numerology.manage")
  return data?.some((p) => user.roles.includes(p.role)) ? user : null
}

const at = { kind: z.enum(KIND_IDS as [Kind, ...Kind[]]), key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60) }
const note = z.string().trim().max(300).optional()
export const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("draft"), ...at, data: z.unknown(), note }),
  z.strictObject({ action: z.literal("publish"), ...at, data: z.unknown(), note }),
  z.strictObject({ action: z.literal("hide"), ...at, note }),
  z.strictObject({ action: z.literal("show"), ...at, note }),
  /** Back to the built-in text. The revisions stay. */
  z.strictObject({ action: z.literal("reset"), ...at, note }),
])
export type Change = z.infer<typeof changeSchema>

export async function editorRows() {
  const { data, error } = await createSupabaseAdminClient().from("numerology_content").select("kind, key, published, draft, hidden, updated_at").order("kind").order("key")
  if (error) throw new NumerologyError("The content database isn't available. Has the numerology migration been applied?", 503)
  return data
}
export async function revisions(kind: string, key: string) {
  const { data, error } = await createSupabaseAdminClient().from("numerology_content_revisions").select("id, action, data, note, created_at").eq("kind", kind).eq("key", key).order("id", { ascending: false }).limit(30)
  if (error) throw new NumerologyError("The history couldn't be loaded.", 503)
  return data
}

const builtIn = (kind: Kind, key: string) => (BUILT_IN[kind] as { id: string }[]).find((i) => i.id === key)

/** Checks a change against its schema and the content it would be part of, then stores it with a revision and an audit entry. */
export async function applyChange(change: Change, actor: string): Promise<void> {
  const { kind, key, action } = change
  let data: Json | null = null
  if (action === "draft" || action === "publish") {
    const parsed = KINDS[kind].safeParse(change.data)
    if (!parsed.success) throw new NumerologyError(parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || kind}: ${i.message}`).join(" · "), 400)
    if (parsed.data.id !== key) throw new NumerologyError("The id inside the item must be the same as its key.", 400)
    data = parsed.data as unknown as Json
    if (action === "publish") {
      const now = await publishedContent()
      const refs = parsed.data as { sources?: string[]; when?: { complete?: string[]; empty?: string[] } }
      const missing = [...(refs.sources ?? []).filter((s) => !now.source.some((x) => x.id === s)), ...[...(refs.when?.complete ?? []), ...(refs.when?.empty ?? [])].filter((p) => !now.plane.some((x) => x.id === p))]
      if (missing.length) throw new NumerologyError(`Not found: ${missing.join(", ")}. Publish it first, or correct the name.`, 400)
      const before = (now[kind] as { id: string }[]).find((i) => i.id === key)
      if (kind === "method" && before) {
        const [a, b] = [before, parsed.data] as unknown as { version: number; adds: string[] }[]
        if (String([...a.adds].sort()) !== String([...b.adds].sort()) && b.version <= a.version) throw new NumerologyError("The calculation changes, so give the method a higher version.", 400)
      }
      const next = mergeContent(now, [{ kind, key, data, hidden: false }])
      if (kind === "number" && !next.number.some((n) => n.id === key && JSON.stringify(n) === JSON.stringify(parsed.data))) throw new NumerologyError("Each number from 1 to 9 must be there exactly once.", 400)
      if (!next.method.some((m) => m.enabled) || (kind === "method" && !(parsed.data as { enabled: boolean }).enabled && now.method.filter((m) => m.enabled && m.id !== key).length === 0)) throw new NumerologyError("At least one method must stay switched on.", 400)
    }
  }
  if (action === "hide") {
    if (!canHide(kind)) throw new NumerologyError("Every report needs this item. It can be edited, not removed.", 400)
    const now = await publishedContent()
    if (kind === "method" && !now.method.some((m) => m.enabled && m.id !== key)) throw new NumerologyError("At least one method must stay switched on.", 400)
    if (kind === "source" && KIND_IDS.some((k) => (now[k] as { sources?: string[] }[]).some((i) => i.sources?.includes(key)))) throw new NumerologyError("This source is still named by other items.", 400)
  }
  const db = createSupabaseAdminClient()
  const row = { draft: { draft: data }, publish: { published: data, draft: null, hidden: false }, hide: { hidden: true }, show: { hidden: false }, reset: { published: null, draft: null, hidden: false } }[action]
  if (action === "reset" && !builtIn(kind, key)) throw new NumerologyError("There is no built-in text to go back to. Hide the item instead.", 400)
  const saved = await db.from("numerology_content").upsert({ kind, key, ...row, updated_by: actor }, { onConflict: "kind,key" })
  if (saved.error) throw new NumerologyError("The change couldn't be saved. Please try again.", 503)
  const kept = await db.from("numerology_content_revisions").insert({ kind, key, action, data, actor_id: actor, note: change.note || null })
  if (kept.error) throw new NumerologyError("The change was saved, but its history entry was not. Please save once more.", 503)
  const audit = await db.from("audit_logs").insert({ actor_id: actor, action: `numerology.${action}`, target_type: "numerology_content", target_id: `${kind}/${key}` })
  if (audit.error) console.error("[numerology] audit entry not written", audit.error.code)
}

// ---------------------------------------------------------------- saved reports
export const saveSchema = z.strictObject({ date: z.string().max(10), method: z.string().max(60), label: z.string().trim().min(1, "Please give the report a name.").max(80) })
export const shareSchema = z.strictObject({ share: z.boolean(), withDate: z.boolean().default(false) })
export type SavedReport = { id: string; label: string; date: string; method: string; methodVersion: number; content: string; savedAt: string; shareToken: string | null; shareDate: boolean }

async function member() {
  const user = await getSessionUser()
  if (user?.status !== "active") throw new NumerologyError("Please sign in first.", 401)
  return user
}
const LIST = "id, label, birth_date, method_id, method_version, content_version, created_at, share_token, share_date"
type ListRow = { id: string; label: string; birth_date: string; method_id: string; method_version: number; content_version: string; created_at: string; share_token: string | null; share_date: boolean }
const saved = (r: ListRow): SavedReport => ({ id: r.id, label: r.label, date: r.birth_date, method: r.method_id, methodVersion: r.method_version, content: r.content_version, savedAt: r.created_at, shareToken: r.share_token, shareDate: r.share_date })

/** Calculated here from the date and the method: what the browser shows is never taken as the report. */
export async function saveReport({ date, method, label }: z.output<typeof saveSchema>): Promise<SavedReport> {
  const user = await member()
  // The reader's own day may already be tomorrow here.
  const latest = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10)
  let report: Report
  try {
    report = buildReport(parseBirthDate(date, latest), method, await publishedContent())
  } catch (error) {
    throw new NumerologyError(error instanceof LoShuInputError ? error.message : "This calculation method isn't available.", 400)
  }
  const { data, error } = await createSupabaseAdminClient().from("numerology_reports")
    .insert({ user_id: user.id, label, birth_date: date, method_id: report.method.id, method_version: report.method.version, content_version: report.content, report: report as unknown as Json })
    .select(LIST).single()
  if (error) throw new NumerologyError(error.code === "P0001" ? error.message : DOWN, error.code === "P0001" ? 409 : 503)
  return saved(data as ListRow)
}

/** These three run as the person themself, so Row-Level Security limits them to their own reports. */
export async function listReports(): Promise<SavedReport[]> {
  await member()
  const { data, error } = await (await createSupabaseServerClient()).from("numerology_reports").select(LIST).order("created_at", { ascending: false }).limit(50)
  if (error) throw new NumerologyError(DOWN, 503)
  return (data as ListRow[]).map(saved)
}
const uuid = z.uuid()
export async function getReport(id: string): Promise<{ saved: SavedReport; report: Report }> {
  await member()
  if (!uuid.safeParse(id).success) throw new NumerologyError("This report isn't here.", 404)
  const { data, error } = await (await createSupabaseServerClient()).from("numerology_reports").select(`${LIST}, report`).eq("id", id).maybeSingle()
  if (error) throw new NumerologyError(DOWN, 503)
  if (!data) throw new NumerologyError("This report isn't here.", 404)
  const row = data as unknown as ListRow & { report: Report }
  return { saved: saved(row), report: row.report }
}
export async function deleteReport(id: string): Promise<void> {
  await member()
  if (!uuid.safeParse(id).success) throw new NumerologyError("This report isn't here.", 404)
  const { data, error } = await (await createSupabaseServerClient()).from("numerology_reports").delete().eq("id", id).select("id")
  if (error) throw new NumerologyError(DOWN, 503)
  if (!data?.length) throw new NumerologyError("This report isn't here.", 404)
}
/** Sharing always makes a new link, so a link taken back never works again. */
export async function shareReport(id: string, { share, withDate }: z.output<typeof shareSchema>): Promise<SavedReport> {
  const user = await member()
  await getReport(id)
  const { data, error } = await createSupabaseAdminClient().from("numerology_reports")
    .update({ share_token: share ? randomUUID() : null, share_date: share && withDate })
    .eq("id", id).eq("user_id", user.id).select(LIST).maybeSingle()
  if (error || !data) throw new NumerologyError(DOWN, 503)
  return saved(data as ListRow)
}
/** For anybody with the link. Without the owner's name for it, and without the birth date unless the owner included it. */
export const sharedReport = cache(async (token: string): Promise<Report | null> => {
  if (!uuid.safeParse(token).success || !isSupabaseConfigured()) return null
  const db = createSupabaseAdminClient()
  const { data, error } = await db.from("numerology_reports").select("report, share_date, user_id").eq("share_token", token).maybeSingle()
  if (error) throw new Error("Shared report unavailable")
  if (!data) return null
  const owner = await db.from("profiles").select("status").eq("id", data.user_id).maybeSingle()
  if (owner.data?.status !== "active") return null
  const row = data as unknown as { report: Report; share_date: boolean }
  return row.share_date ? row.report : withoutDate(row.report)
})
