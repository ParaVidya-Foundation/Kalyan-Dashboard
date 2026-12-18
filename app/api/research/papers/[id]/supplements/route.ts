import { readLimited } from "@/lib/api-helpers"
import { ResearchError } from "@/lib/server/research/db"
import { addSupplement, MAX_EXTRA_BYTES, removeSupplement } from "@/lib/server/research/files"
import { answer, idOf, ok, sameSite } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string }> }

/** POST ?title=&name=, with the file as the body. */
export function POST(request: Request, { params }: Context) {
  return answer(async () => {
    sameSite(request)
    const query = new URL(request.url).searchParams
    const bytes = await readLimited(request, MAX_EXTRA_BYTES)
    if (!bytes?.length) throw new ResearchError("A supplementary file can have up to 4 MB.", 413)
    await addSupplement(idOf((await params).id), query.get("title") ?? "", query.get("name") ?? "", bytes)
    return ok({ ok: true }, 201)
  })
}

/** DELETE ?supplement=<id> */
export function DELETE(request: Request) {
  return answer(async () => {
    sameSite(request)
    await removeSupplement(idOf(new URL(request.url).searchParams.get("supplement")))
    return ok({ ok: true })
  })
}
