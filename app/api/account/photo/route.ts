import { NextResponse } from "next/server"
import { jsonError, readLimited } from "@/lib/api-helpers"
import { MAX_PHOTO_BYTES, deletePhotos, normalisePhoto, readPhoto, savePhoto } from "@/lib/server/profile-data"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const signedIn = async () => (await getSessionUser().catch(() => null))?.status === "active"

/** Route Handlers don't get the Origin check Server Actions have, so refuse other sites' requests here. */
function fromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin")
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  try {
    return !!origin && new URL(origin).host === host
  } catch {
    return false
  }
}

/** GET: the user's own photo. There is no way to ask for someone else's. */
export async function GET() {
  const photo = await readPhoto().catch(() => null)
  if (!photo) return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } })
  return new NextResponse(photo, {
    headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600", Vary: "Cookie" },
  })
}

/** POST: the raw image as the request body. It is always decoded and re-encoded before being stored. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed", 403)
  if (!(await signedIn())) return jsonError("Your session has ended. Please sign in again.", 401)
  const bytes = await readLimited(request, MAX_PHOTO_BYTES)
  if (!bytes) return jsonError("Choose a photo smaller than 4 MB.", 413)
  const webp = await normalisePhoto(bytes)
  if (!webp) return jsonError("That file isn't a JPEG, PNG or WebP photo.", 415)
  if (!(await savePhoto(webp))) return jsonError("Your photo couldn't be saved. Please try again.", 503)
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}

export async function DELETE(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed", 403)
  if (!(await signedIn())) return jsonError("Your session has ended. Please sign in again.", 401)
  return (await deletePhotos()) ? NextResponse.json({ ok: true }) : jsonError("Your photo couldn't be removed. Please try again.", 503)
}
