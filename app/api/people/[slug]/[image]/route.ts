import { readImage } from "@/lib/server/connect/cover"
import { tooMany } from "@/lib/server/rate-limit"
import { answer, missing } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET: a profile photo or cover, if its owner lets this viewer see it. "Not allowed" and "not there" look the same. */
export const GET = (request: Request, { params }: { params: Promise<{ slug: string; image: string }> }) =>
  answer(async () => {
    const limited = tooMany(request, "reading")
    if (limited) return limited
    const { slug, image } = await params
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || (image !== "photo" && image !== "cover")) throw missing()
    const viewer = await getSessionUser().catch(() => null)
    const file = await readImage(slug, image, viewer?.id ?? null)
    if (!file) throw missing()
    return new Response(file, {
      headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "Cache-Control": "private, max-age=300", Vary: "Cookie" },
    })
  })
