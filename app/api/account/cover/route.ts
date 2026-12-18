import { NextResponse } from "next/server"
import { jsonError, readLimited } from "@/lib/api-helpers"
import { saveCover } from "@/lib/server/connect/cover"
import { MAX_PHOTO_BYTES, normalisePhoto } from "@/lib/server/profile-data"
import { tooMany } from "@/lib/server/rate-limit"
import { answer, PRIVATE, sameSite } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const change = (request: Request, image: () => Promise<Buffer | null | Response>) =>
  answer(async () => {
    sameSite(request)
    const user = await getSessionUser().catch(() => null)
    if (user?.status !== "active") return jsonError("Your session has ended. Please sign in again.", 401)
    const limited = tooMany(request, "files", user.id)
    if (limited) return limited
    const webp = await image()
    if (webp instanceof Response) return webp
    if (!(await saveCover(user.id, webp))) return jsonError("Your cover image couldn't be saved. Please try again.", 503)
    return NextResponse.json({ ok: true }, { headers: PRIVATE })
  })

/** POST: the raw image as the request body. It is always decoded and re-encoded before being stored. */
export const POST = (request: Request) =>
  change(request, async () => {
    const bytes = await readLimited(request, MAX_PHOTO_BYTES)
    if (!bytes) return jsonError("Choose a photo smaller than 4 MB.", 413)
    return (await normalisePhoto(bytes, 1600, 400)) ?? jsonError("That file isn't a JPEG, PNG or WebP photo.", 415)
  })
export const DELETE = (request: Request) => change(request, async () => null)
