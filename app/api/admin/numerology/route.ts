import { parseJson } from "@/lib/api-helpers"
import { applyChange, changeSchema, editorRows, getNumerologyEditor, NumerologyError, revisions } from "@/lib/server/numerology"
import { answer } from "@/lib/server/numerology-route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

async function editor() {
  const user = await getNumerologyEditor().catch(() => null)
  if (!user) throw new NumerologyError("Not found.", 404)
  return user
}

/** GET [?kind=&key=]: every changed item, or one item's history. Needs `numerology.manage`. */
export const GET = (request: Request) =>
  answer(request, async () => {
    await editor()
    const q = new URL(request.url).searchParams
    const [kind, key] = [q.get("kind"), q.get("key")]
    return kind && key ? { revisions: await revisions(kind, key) } : { rows: await editorRows() }
  })

/** POST {action: draft | publish | hide | show | reset, kind, key, data?, note?}. Needs `numerology.manage`. */
export const POST = (request: Request) =>
  answer(request, async () => {
    const user = await editor()
    const body = await parseJson(request, changeSchema)
    if ("response" in body) return body.response
    await applyChange(body.data, user.id)
    return { ok: true }
  })
