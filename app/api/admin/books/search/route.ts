import { NextResponse } from "next/server"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { bookSearchSchema } from "@/lib/books/types"
import { searchBooks } from "@/lib/server/books/knowledge"
import { getBookManager } from "@/lib/server/books/library"
import { fromThisSite } from "@/lib/server/origin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/admin/books/search: the passages the library finds for a question, without an answer. Needs `books.manage`. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  if (!(await getBookManager().catch(() => null))) return jsonError("Not found.", 404)
  const parsed = await parseJson(request, bookSearchSchema)
  if ("response" in parsed) return parsed.response
  const { question, subject, bookId } = parsed.data
  try {
    return NextResponse.json({ passages: await searchBooks({ question, subjects: subject ? [subject] : [], bookId, staff: true }) }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("The search didn't work. Please try again.", 503)
  }
}
