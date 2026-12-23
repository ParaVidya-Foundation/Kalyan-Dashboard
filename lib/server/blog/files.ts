import "server-only"
import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { fnOf, type DeskName } from "@/lib/blogs/desks"
import { PICTURE_WIDTHS, type Size } from "@/lib/blogs/types"
import { createSupabaseAdminClient } from "../admin"
import { asServer, asUser, ResearchError } from "../research/db"

/** Each blog has its own bucket. */
const files = (desk: DeskName) => createSupabaseAdminClient().storage.from(desk === "ai" ? "ai-blogs" : "blogs")
type Variant = { name: string; data: Buffer; type: string }

/**
 * A picture is judged by its contents, never by its name or the type the browser gives: only what decodes as JPEG, PNG
 * or WebP passes. It is always drawn again, which removes hidden data (place, camera, comments) and anything that
 * isn't a picture. Null: not a usable picture.
 */
export async function preparePicture(bytes: Uint8Array): Promise<(Size & { variants: Variant[] }) | null> {
  try {
    const source = sharp(bytes, { limitInputPixels: 50_000_000, failOn: "error" })
    const { format } = await source.metadata()
    if (format !== "jpeg" && format !== "png" && format !== "webp") return null
    // Turned upright and decoded once; the sizes are made from this.
    const { data, info } = await source.rotate().resize(PICTURE_WIDTHS.at(-1), 6000, { fit: "inside", withoutEnlargement: true }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true })
    if (info.width < 100 || info.height < 60) return null
    const upright = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    const widths = [...PICTURE_WIDTHS.filter((w) => w < info.width), info.width]
    const variants = await Promise.all<Variant>([
      ...widths.map(async (w) => ({ name: `${w}.webp`, type: "image/webp", data: await upright().resize(w).webp({ quality: 80 }).toBuffer() })),
      // The picture shown when a link to the article is shared.
      upright().resize(1200, 630, { fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer().then((d) => ({ name: "og.jpg", type: "image/jpeg", data: d })),
    ])
    return { width: info.width, height: info.height, widths, variants }
  } catch {
    return null
  }
}

/** Store a picture of an article. The database is asked first, as the person, whether they may (`blog_asset_may`). */
export async function savePicture(blog: string, user: string, bytes: Uint8Array, desk: DeskName = "blog"): Promise<{ id: string } & Size> {
  await asUser(fnOf(desk, "asset_may"), { p_blog: blog })
  const picture = await preparePicture(bytes)
  if (!picture) throw new ResearchError("That file isn't a JPEG, PNG or WebP picture, or it is too small.", 415)
  const id = randomUUID()
  const { variants, ...size } = picture
  const names = variants.map((v) => `${blog}/${id}/${v.name}`)
  try {
    const stored = await Promise.all(variants.map((v, i) => files(desk).upload(names[i], v.data, { contentType: v.type })))
    if (stored.some((s) => s.error)) throw new ResearchError("The picture couldn't be saved. Please try again.", 503)
    await asServer(fnOf(desk, "asset_add"), { p_id: id, p_blog: blog, p_user: user, p_size: variants.reduce((n, v) => n + v.data.length, 0), p_width: size.width, p_height: size.height, p_widths: size.widths, p_alt: null })
  } catch (error) {
    await files(desk).remove(names)
    throw error
  }
  return { id, ...size, ...(desk === "ai" && { ai: true as const }) }
}

type Stored = { path: string; widths: number[] }
/** The nearest size that exists. Public pictures for everyone; others only for the author and administrators. */
export async function readPicture(id: string, size: number | "og", signedIn: boolean, desk: DeskName = "blog"): Promise<{ file: Blob; open: boolean } | null> {
  const open = await asServer<Stored | null>(fnOf(desk, "asset_public"), { p_id: id })
  const asset = open ?? (signedIn ? await asUser<Stored | null>(fnOf(desk, "asset_private"), { p_id: id }) : null)
  if (!asset) return null
  const name = size === "og" ? "og.jpg" : `${asset.widths.find((w) => w >= size) ?? asset.widths.at(-1)}.webp`
  const { data } = await files(desk).download(`${asset.path}/${name}`)
  return data && { file: data, open: !!open }
}

/**
 * Delete files nothing refers to any more. The database decides which: rows of pictures without a use go first, and every
 * deleted row (also when an article or account is deleted) leaves its path in a list that is worked off here.
 */
export async function sweepFiles(blog: string | null = null, desk: DeskName = "blog"): Promise<number> {
  await asServer(fnOf(desk, "orphans"), { p_blog: blog })
  const waiting = await asServer<Stored[]>(fnOf(desk, "trash_list"))
  if (!waiting.length) return 0
  const { error } = await files(desk).remove(waiting.flatMap((f) => [...f.widths.map((w) => `${f.path}/${w}.webp`), `${f.path}/og.jpg`]))
  if (error) throw error
  await asServer(fnOf(desk, "trash_done"), { p_paths: waiting.map((f) => f.path) })
  return waiting.length
}
export const sweepQuietly = (desk: DeskName = "blog") => sweepFiles(null, desk).catch((error) => console.error("[blogs] sweep", error instanceof Error ? error.message : error))
