import "server-only"
import { z } from "zod"
import { entrySchema, type Entry } from "@/lib/library/types"
import { createSupabaseAdminClient } from "./admin"
import { isSupabaseConfigured } from "./env"
import { getSessionUser, type SessionUser } from "./session"
import { createSupabaseServerClient } from "./supabase"
import type { Json } from "./database.types"

/** The signed-in user if they may edit the knowledge library (`library.manage`), else null. */
export async function getLibraryEditor(): Promise<SessionUser | null> {
  const user = await getSessionUser()
  if (user?.status !== "active") return null
  const { data } = await (await createSupabaseServerClient()).from("role_permissions").select("role").eq("permission", "library.manage")
  return data?.some((p) => user.roles.includes(p.role)) ? user : null
}

export type Override = { entry: Entry; hidden: boolean }

/**
 * Published overrides for readers. Never throws: with no database, no table yet (migration not
 * applied) or a bad row, the repository's entries are simply used as they are.
 */
export async function publishedOverrides(): Promise<Override[]> {
  if (!isSupabaseConfigured()) return []
  try {
    const { data, error } = await createSupabaseAdminClient().from("library_entries").select("data, hidden").eq("status", "published")
    if (error) return []
    return (data ?? []).flatMap((row) => {
      const parsed = entrySchema.safeParse(row.data)
      return parsed.success ? [{ entry: parsed.data, hidden: row.hidden }] : []
    })
  } catch {
    return []
  }
}

export class LibraryStoreError extends Error {
  constructor(readonly op: string, readonly cause?: unknown) {
    super(`library ${op} failed`)
  }
}

export async function listEditorRows() {
  const { data, error } = await createSupabaseAdminClient().from("library_entries").select("slug, data, status, hidden, draft, updated_at").order("slug")
  if (error) throw new LibraryStoreError("list", error)
  return data
}

export async function listRevisions(slug: string) {
  const { data, error } = await createSupabaseAdminClient().from("library_entry_revisions").select("id, status, hidden, note, created_at, data").eq("slug", slug).order("created_at", { ascending: false }).limit(20)
  if (error) throw new LibraryStoreError("revisions", error)
  return data
}

export const editSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("draft"), entry: entrySchema, note: z.string().max(300).optional() }),
  z.object({ action: z.literal("publish"), entry: entrySchema, note: z.string().max(300).optional() }),
  z.object({ action: z.literal("hide"), entry: entrySchema }),
  z.object({ action: z.literal("unhide"), slug: z.string().max(80) }),
  /** Delete the database row: the repository's entry (if any) shows again. Revisions are kept. */
  z.object({ action: z.literal("revert"), slug: z.string().max(80) }),
])
export type Edit = z.infer<typeof editSchema>

/** Apply an editor's change, keep a revision and write the audit log. */
export async function applyEdit(edit: Edit, actorId: string) {
  const db = createSupabaseAdminClient()
  const slug = "entry" in edit ? edit.entry.slug : edit.slug
  const existing = await db.from("library_entries").select("status").eq("slug", slug).maybeSingle()
  if (existing.error) throw new LibraryStoreError("read", existing.error)
  const row = existing.data
  const data = ("entry" in edit ? edit.entry : null) as unknown as Json
  let result
  switch (edit.action) {
    case "draft":
      result = !row
        ? await db.from("library_entries").insert({ slug, data, status: "draft", updated_by: actorId })
        : row.status === "published"
          ? await db.from("library_entries").update({ draft: data, updated_by: actorId }).eq("slug", slug)
          : await db.from("library_entries").update({ data, updated_by: actorId }).eq("slug", slug)
      break
    case "publish":
      result = !row
        ? await db.from("library_entries").insert({ slug, data, status: "published", updated_by: actorId })
        : await db.from("library_entries").update({ data, status: "published", draft: null, hidden: false, updated_by: actorId }).eq("slug", slug)
      break
    case "hide":
      result = !row
        ? await db.from("library_entries").insert({ slug, data, status: "published", hidden: true, updated_by: actorId })
        : await db.from("library_entries").update({ status: "published", hidden: true, updated_by: actorId }).eq("slug", slug)
      break
    case "unhide":
      result = await db.from("library_entries").update({ hidden: false, updated_by: actorId }).eq("slug", slug)
      break
    case "revert":
      result = await db.from("library_entries").delete().eq("slug", slug)
      break
  }
  if (result.error) throw new LibraryStoreError(edit.action, result.error)
  if ("entry" in edit) {
    const rev = await db.from("library_entry_revisions").insert({
      slug, data, status: edit.action === "draft" ? "draft" : "published", hidden: edit.action === "hide", actor_id: actorId, note: "note" in edit ? edit.note ?? null : null,
    })
    if (rev.error) console.error("[library] revision not written", rev.error.code)
  }
  const audit = await db.from("audit_logs").insert({ actor_id: actorId, action: `library.${edit.action}`, target_type: "library_entry", target_id: slug })
  if (audit.error) console.error("[library] audit entry not written", audit.error.code)
}
