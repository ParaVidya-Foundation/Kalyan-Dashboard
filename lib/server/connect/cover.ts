import "server-only"
import { randomUUID } from "node:crypto"
import { createSupabaseAdminClient } from "../admin"
import { asServer } from "../research/db"

const files = () => createSupabaseAdminClient().storage.from("avatars")

/** Store a cover already passed through `normalisePhoto`, or remove it (null), then delete the one it replaces. `userId` comes from the session. */
export async function saveCover(userId: string, webp: Buffer | null): Promise<boolean> {
  const path = webp && `${userId}/cover/${randomUUID()}.webp`
  if (webp && path && (await files().upload(path, webp, { contentType: "image/webp" })).error) return false
  try {
    const previous = await asServer<string | null>("connect_cover_set", { p_user: userId, p_path: path })
    if (previous) await files().remove([previous])
    return true
  } catch (error) {
    if (path) await files().remove([path])
    throw error
  }
}

/** A photo or cover, if the database says this viewer may see it. `viewerId` comes from the session. */
export async function readImage(slug: string, kind: "photo" | "cover", viewerId: string | null): Promise<Blob | null> {
  const path = await asServer<string | null>("connect_image", { p_slug: slug, p_kind: kind, p_viewer: viewerId })
  return path ? (await files().download(path)).data : null
}

/** Before an account is deleted: its database rows go with the user, files don't. */
export async function deleteCovers(userId: string): Promise<boolean> {
  const { data, error } = await files().list(`${userId}/cover`, { limit: 1000 })
  if (error) return false
  return !data.length || !(await files().remove(data.map((f) => `${userId}/cover/${f.name}`))).error
}
