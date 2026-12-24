import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { getBookManager } from "@/lib/server/books/library"
import { fromThisSite } from "@/lib/server/origin"
import { findPassages } from "@/lib/server/scripture/chat"
import { scriptureDeps } from "@/lib/server/scripture/knowledge"
import { readCatalogue, setVisibility } from "@/lib/server/scripture/store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("visibility"), edition: z.string().max(100), visibility: z.enum(["staff", "public"]) }),
  z.object({ action: z.literal("search"), question: z.string().trim().min(2).max(600) }),
])

/** POST /api/admin/scripture: who may see an edition, or what the search finds. Needs `books.manage` with two-step sign-in. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  if (!(await getBookManager().catch(() => null))) return jsonError("Not found.", 404)
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  const input = parsed.data
  try {
    if (input.action === "visibility") return (await setVisibility(input.edition, input.visibility)) ? NextResponse.json(await readCatalogue(true)) : jsonError("Not found.", 404)
    const { hits, focus, missing } = await findPassages({ question: input.question, works: [], schools: [], languages: [] }, null, scriptureDeps(true))
    return NextResponse.json({ missing, verses: focus, hits: hits.slice(0, 12).map(({ edition, address, page, content, score }) => ({ edition, address, page, score, content: content.slice(0, 300) })) })
  } catch (error) {
    console.error("[scripture]", error)
    return jsonError("That didn't work. Please try again.", 503)
  }
}
