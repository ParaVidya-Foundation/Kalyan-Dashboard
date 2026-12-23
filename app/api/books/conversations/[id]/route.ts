import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError } from "@/lib/api-helpers"
import { deleteConversation, readConversation } from "@/lib/server/books/store"
import { fromThisSite } from "@/lib/server/origin"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }
type Context = { params: Promise<{ id: string }> }

/** The caller's own conversation id, or the response to send. Someone else's looks like a missing one. */
async function open({ params }: Context): Promise<{ id: string } | { response: NextResponse }> {
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return { response: jsonError("Please sign in first.", 401) }
  const id = z.uuid().safeParse((await params).id)
  return id.success ? { id: id.data } : { response: jsonError("Conversation not found.", 404) }
}

export async function GET(_request: Request, context: Context) {
  const opened = await open(context)
  if ("response" in opened) return opened.response
  try {
    const conversation = await readConversation(opened.id)
    return conversation ? NextResponse.json(conversation, { headers }) : jsonError("Conversation not found.", 404)
  } catch (error) {
    console.error("[books]", error)
    return jsonError("This conversation is unavailable right now.", 503)
  }
}

export async function DELETE(request: Request, context: Context) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const opened = await open(context)
  if ("response" in opened) return opened.response
  try {
    return (await deleteConversation(opened.id)) ? NextResponse.json({ deleted: true }, { headers }) : jsonError("Conversation not found.", 404)
  } catch (error) {
    console.error("[books]", error)
    return jsonError("This conversation couldn't be deleted. Please try again.", 503)
  }
}
