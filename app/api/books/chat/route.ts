import { NextResponse } from "next/server"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { bookChatRequestSchema } from "@/lib/books/types"
import { BookChatError } from "@/lib/server/books/chat"
import { askLibrary } from "@/lib/server/books/knowledge"
import { getBookManager } from "@/lib/server/books/library"
import { ProviderError } from "@/lib/server/books/providers"
import { fromThisSite } from "@/lib/server/origin"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

const PROBLEM: Record<ProviderError["kind"], string> = {
  setup: "Book chat isn't switched on yet.",
  quota: "Book chat has used up its AI allowance for now. Please try again later.",
  busy: "The AI service is busy. Please try again in a minute.",
  declined: "The AI service couldn't answer this question.",
  down: "The AI service didn't respond. Please try again.",
}

/** POST /api/books/chat: answer a question from the books, with sources. Signed-in users only. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return jsonError("Please sign in to ask the books.", 401)
  const parsed = await parseJson(request, bookChatRequestSchema)
  if ("response" in parsed) return parsed.response
  try {
    const { question, book, subject, conversationId } = parsed.data
    // Administrators also search the books that are not cleared for the public.
    const staff = !!(await getBookManager().catch(() => null))
    const answer = await askLibrary({ userId: user.id, question, book: book ?? null, subject: subject ?? null, conversationId: conversationId ?? null }, staff)
    return NextResponse.json(answer, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof BookChatError) {
      const response = jsonError(error.message, error.status)
      if (error.retryAfter) response.headers.set("Retry-After", String(error.retryAfter))
      return response
    }
    if (error instanceof ProviderError) return jsonError(PROBLEM[error.kind], error.kind === "quota" || error.kind === "setup" ? 503 : 502)
    console.error("[books]", error)
    return jsonError("Book chat is unavailable right now. Please try again.", 503)
  }
}
