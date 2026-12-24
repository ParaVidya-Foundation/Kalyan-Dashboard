import { jsonError, parseJson } from "@/lib/api-helpers"
import { scriptureRequestSchema, type ScriptureEvent } from "@/lib/scripture/types"
import { BookChatError } from "@/lib/server/books/chat"
import { getBookManager } from "@/lib/server/books/library"
import { fromThisSite } from "@/lib/server/origin"
import { askScripture } from "@/lib/server/scripture/chat"
import { scriptureDeps } from "@/lib/server/scripture/knowledge"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * POST /api/scripture/chat: one JSON object per line (`ScriptureEvent`). The verses arrive as soon as
 * they are found; the explanation comes in one piece, after every quotation in it has been checked.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return jsonError("Please sign in to ask the scriptures.", 401)
  const parsed = await parseJson(request, scriptureRequestSchema)
  if ("response" in parsed) return parsed.response
  const { conversationId, ...scope } = parsed.data
  // Administrators also search the texts that wait for a decision.
  const staff = !!(await getBookManager().catch(() => null))
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // A reader who left still has the answer saved in their conversation.
      const emit = (event: ScriptureEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {}
      }
      try {
        emit({ type: "answer", answer: await askScripture({ ...scope, userId: user.id, conversationId: conversationId ?? null }, scriptureDeps(staff), emit) })
      } catch (error) {
        if (error instanceof BookChatError) emit({ type: "error", message: error.message, status: error.status })
        else {
          console.error("[scripture]", error)
          emit({ type: "error", message: "The scripture chat is unavailable right now. Please try again.", status: 503 })
        }
      }
      try {
        controller.close()
      } catch {}
    },
  })
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store", "X-Accel-Buffering": "no" } })
}
