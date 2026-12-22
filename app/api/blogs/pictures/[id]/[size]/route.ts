import { readPicture } from "@/lib/server/blog/files"
import { answer, idOf, missing, PRIVATE } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * GET a picture. Those of public articles may be kept for an hour by browsers and the CDN, so after an article is taken
 * down its pictures can live that much longer. All others are never kept, and "not allowed" looks like "not there".
 */
export const GET = (_request: Request, { params }: { params: Promise<{ id: string; size: string }> }) =>
  answer(async () => {
    const { id, size } = await params
    if (size !== "og" && !/^\d{2,4}$/.test(size)) throw missing()
    const signedIn = !!(await getSessionUser().catch(() => null))
    const picture = await readPicture(idOf(id), size === "og" ? "og" : Number(size), signedIn)
    if (!picture) throw missing()
    return new Response(picture.file, {
      headers: { ...PRIVATE, ...(picture.open && { "Cache-Control": "public, max-age=3600, s-maxage=3600" }), "Content-Type": size === "og" ? "image/jpeg" : "image/webp", "Content-Disposition": "inline" },
    })
  })
