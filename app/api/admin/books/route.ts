import { NextResponse } from "next/server"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { bookUploadSchema } from "@/lib/books/types"
import { auditBook, getBookManager, libraryStats, listLibrary, signUpload, startUpload } from "@/lib/server/books/library"
import { fromThisSite } from "@/lib/server/origin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }

/** GET /api/admin/books: every book with its recent processing jobs, and figures about the library. Needs `books.manage`. */
export async function GET() {
  if (!(await getBookManager().catch(() => null))) return jsonError("Not found.", 404)
  try {
    const [books, stats] = await Promise.all([listLibrary(), libraryStats()])
    return NextResponse.json({ books, stats }, { headers })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("The library is unavailable right now.", 503)
  }
}

/**
 * POST /api/admin/books: register a book or a new file for one. Answers with a one-time `uploadUrl`:
 * PUT the file there, then POST {action: "process", ingestionId} to /api/admin/books/{bookId}.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const manager = await getBookManager().catch(() => null)
  if (!manager) return jsonError("Not found.", 404)
  const parsed = await parseJson(request, bookUploadSchema)
  if ("response" in parsed) return parsed.response
  try {
    const { bookId, ingestionId, storagePath, contentType } = await startUpload(parsed.data, manager.id)
    const uploadUrl = await signUpload(storagePath)
    await auditBook(manager.id, "book.upload", bookId)
    return NextResponse.json({ bookId, ingestionId, uploadUrl, contentType }, { status: 201, headers })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("The upload couldn't be started. Please try again.", 503)
  }
}
