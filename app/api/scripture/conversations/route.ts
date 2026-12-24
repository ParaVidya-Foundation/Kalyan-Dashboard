import { NextResponse } from "next/server"
import { jsonError } from "@/lib/api-helpers"
import { listScriptureConversations } from "@/lib/server/scripture/store"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/scripture/conversations: the caller's recent conversations and saved answers. */
export async function GET() {
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return jsonError("Please sign in first.", 401)
  try {
    return NextResponse.json(await listScriptureConversations(), { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[scripture]", error)
    return jsonError("Your conversations are unavailable right now.", 503)
  }
}
