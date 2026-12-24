import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError } from "@/lib/api-helpers"
import { deleteConversation } from "@/lib/server/books/store"
import { fromThisSite } from "@/lib/server/origin"
import { readScriptureConversation } from "@/lib/server/scripture/store"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }
type Context = { params: Promise<{ id: string }> }

/** The caller's own conversation, or the response to send. Someone else's looks like a missing one. */
async function open({ params }: Context) {
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return { response: jsonError("Please sign in first.", 401) }
  const id = z.uuid().safeParse((await params).id)
  const messages = id.success ? await readScriptureConversation(id.data) : null
  return id.success && messages ? { id: id.data, messages } : { response: jsonError("Conversation not found.", 404) }
}
const failed = (error: unknown) => {
  console.error("[scripture]", error)
  return jsonError("This conversation is unavailable right now.", 503)
}

export async function GET(_request: Request, context: Context) {
  try {
    const opened = await open(context)
    return "response" in opened ? opened.response! : NextResponse.json({ messages: opened.messages }, { headers })
  } catch (error) {
    return failed(error)
  }
}

export async function DELETE(request: Request, context: Context) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  try {
    const opened = await open(context)
    if ("response" in opened) return opened.response!
    return (await deleteConversation(opened.id)) ? NextResponse.json({ deleted: true }, { headers }) : jsonError("Conversation not found.", 404)
  } catch (error) {
    return failed(error)
  }
}
