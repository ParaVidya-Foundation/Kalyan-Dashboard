import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { bookActionSchema } from "@/lib/books/types"
import { auditBook, getBookManager, queueIngestion, removeBook, reprocessBook, retryBook, setBookStatus, updateBook } from "@/lib/server/books/library"
import { fromThisSite } from "@/lib/server/origin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }
type Context = { params: Promise<{ id: string }> }

async function open({ params }: Context) {
  const manager = await getBookManager().catch(() => null)
  const id = z.uuid().safeParse((await params).id)
  return manager && id.success ? { manager, id: id.data } : null
}

/** POST: queue an uploaded file, try a failed one again, rebuild the index, change details, publish, or unpublish. Needs `books.manage`. */
export async function POST(request: Request, context: Context) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const opened = await open(context)
  if (!opened) return jsonError("Not found.", 404)
  const { manager, id } = opened
  const parsed = await parseJson(request, bookActionSchema)
  if ("response" in parsed) return parsed.response
  const body = parsed.data
  try {
    if (body.action === "process") {
      if (!(await queueIngestion(id, body.ingestionId))) return jsonError("The uploaded file wasn't found, or it is already being processed.", 409)
      await auditBook(manager.id, "book.queue", id)
      return NextResponse.json({ status: "queued" }, { status: 202, headers })
    }
    if (body.action === "retry" || body.action === "reprocess") {
      const queued = body.action === "retry" ? await retryBook(id) : await reprocessBook(id, body.reread, manager.id)
      if (!queued) return jsonError(body.action === "retry" ? "There is no failed file to try again." : "This book is already waiting to be processed, or it has no file yet.", 409)
      await auditBook(manager.id, "book.reprocess", id)
      return NextResponse.json({ status: "queued" }, { status: 202, headers })
    }
    if (body.action === "details") {
      if (!(await updateBook(id, body))) return jsonError("Not found.", 404)
      await auditBook(manager.id, "book.update", id)
      return NextResponse.json({ status: "saved" }, { headers })
    }
    const publish = body.action === "publish"
    if (!(await setBookStatus(id, publish ? "published" : "archived"))) return jsonError(publish ? "This book has no processed text yet." : "Not found.", publish ? 409 : 404)
    await auditBook(manager.id, publish ? "book.publish" : "book.unpublish", id)
    return NextResponse.json({ status: publish ? "published" : "archived" }, { headers })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("This change couldn't be saved. Please try again.", 503)
  }
}

/** DELETE: remove a book, its files and its search index. Needs `books.manage`. */
export async function DELETE(request: Request, context: Context) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const opened = await open(context)
  if (!opened) return jsonError("Not found.", 404)
  try {
    if (!(await removeBook(opened.id))) return jsonError("Not found.", 404)
    await auditBook(opened.manager.id, "book.delete", opened.id)
    return NextResponse.json({ deleted: true }, { headers })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("This book couldn't be deleted. Please try again.", 503)
  }
}
