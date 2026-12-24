import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError } from "@/lib/api-helpers"
import { getBookManager } from "@/lib/server/books/library"
import { tooMany } from "@/lib/server/rate-limit"
import { attribution } from "@/lib/server/scripture/chat"
import { createScriptureStore } from "@/lib/server/scripture/store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({ work: z.string().regex(/^[a-z0-9-]{2,80}$/), verse: z.string().regex(/^\d{1,4}(\.\d{1,4}){0,3}$/) })

/** GET /api/scripture/verse?work=&verse=: the commentaries on one verse, each with its school and source. */
export async function GET(request: Request) {
  const limited = tooMany(request, "reading")
  if (limited) return limited
  const query = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!query.success) return jsonError("This verse doesn't exist.", 400)
  const { work, verse } = query.data
  try {
    const store = createScriptureStore(null, !!(await getBookManager().catch(() => null)))
    const [hits, { editions }] = await Promise.all([store.at(work, [verse]), store.library()])
    const comments = Map.groupBy(hits.filter((h) => h.kind === "commentary"), (h) => `${h.edition} ${h.address}`)
    return NextResponse.json(
      { commentaries: [...comments.values()].map((parts) => ({ address: parts[0].address, page: parts[0].page, text: parts.map((p) => p.content).join("\n\n"), from: attribution(editions.find((e) => e.edition === parts[0].edition)!) })) },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch (error) {
    console.error("[scripture]", error)
    return jsonError("The commentaries are unavailable right now. Please try again.", 503)
  }
}
