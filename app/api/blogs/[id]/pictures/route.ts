import { readLimited } from "@/lib/api-helpers"
import { MAX_PICTURE_BYTES } from "@/lib/blogs/types"
import { savePicture } from "@/lib/server/blog/files"
import { tooMany } from "@/lib/server/rate-limit"
import { ResearchError } from "@/lib/server/research/db"
import { answer, idOf, ok, sameSite } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST: a picture for this article, as the raw request body. */
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => {
    sameSite(request)
    const user = await getSessionUser().catch(() => null)
    if (user?.status !== "active") throw new ResearchError("Please sign in first.", 401, "sign-in")
    const limited = tooMany(request, "files", user.id)
    if (limited) return limited
    const id = idOf((await params).id)
    const bytes = await readLimited(request, MAX_PICTURE_BYTES)
    if (!bytes) throw new ResearchError("Choose a picture smaller than 4 MB.", 413)
    return ok(await savePicture(id, user.id, bytes), 201)
  })
