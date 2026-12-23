import "server-only"
import { readLimited } from "@/lib/api-helpers"
import { fnOf, type DeskName } from "@/lib/blogs/desks"
import { cleanDoc } from "@/lib/blogs/doc"
import { MAX_PICTURE_BYTES, saveSchema, type State } from "@/lib/blogs/types"
import { tooMany } from "@/lib/server/rate-limit"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { answer, idOf, missing, ok, PRIVATE, sameSite } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"
import { readPicture, savePicture } from "./files"

/** The handlers behind /api/blogs and /api/aiblogs. The database function of the desk decides who may do it. */

/** POST: save the text of an article, by hand or automatically. 412 means it was changed somewhere else in the meantime. */
export const saveRoute = (desk: DeskName) => (request: Request) =>
  answer(async () => {
    sameSite(request)
    const bytes = await readLimited(request, 1_500_000)
    if (!bytes) throw new ResearchError("This article is too long. Please split it into parts.", 413)
    let body: unknown
    try {
      body = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      throw new ResearchError("Please check the form.", 400)
    }
    const parsed = saveSchema.safeParse(body)
    if (!parsed.success) throw new ResearchError(parsed.error.issues[0]?.message ?? "Please check the form.", 400)
    const { id, version, key, manual, summary, keep, article } = parsed.data
    return ok(await asUser<State>(fnOf(desk, "save"), { p_id: id, p_version: version, p: { ...article, content: cleanDoc(article.content) }, p_key: key, p_manual: manual, p_summary: summary, p_keep: keep }))
  })

/** POST: a picture for this article, as the raw request body. */
export const addPictureRoute = (desk: DeskName) => (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => {
    sameSite(request)
    const user = await getSessionUser().catch(() => null)
    if (user?.status !== "active") throw new ResearchError("Please sign in first.", 401, "sign-in")
    const limited = tooMany(request, "files", user.id)
    if (limited) return limited
    const id = idOf((await params).id)
    const bytes = await readLimited(request, MAX_PICTURE_BYTES)
    if (!bytes) throw new ResearchError("Choose a picture smaller than 4 MB.", 413)
    return ok(await savePicture(id, user.id, bytes, desk), 201)
  })

/**
 * GET a picture. Those of public articles may be kept for an hour by browsers and the CDN, so after an article is taken
 * down its pictures can live that much longer. All others are never kept, and "not allowed" looks like "not there".
 */
export const pictureRoute = (desk: DeskName) => (_request: Request, { params }: { params: Promise<{ id: string; size: string }> }) =>
  answer(async () => {
    const { id, size } = await params
    if (size !== "og" && !/^\d{2,4}$/.test(size)) throw missing()
    const signedIn = !!(await getSessionUser().catch(() => null))
    const picture = await readPicture(idOf(id), size === "og" ? "og" : Number(size), signedIn, desk)
    if (!picture) throw missing()
    return new Response(picture.file, {
      headers: { ...PRIVATE, ...(picture.open && { "Cache-Control": "public, max-age=3600, s-maxage=3600" }), "Content-Type": size === "og" ? "image/jpeg" : "image/webp", "Content-Disposition": "inline" },
    })
  })
