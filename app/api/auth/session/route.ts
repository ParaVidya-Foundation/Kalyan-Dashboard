import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/server/session"

export const dynamic = "force-dynamic"

/**
 * The signed-in user for the header and sidebar, or `{ user: null }` for guests.
 * Pages stay static and cacheable; only this small, private, uncached call is per-user.
 */
export async function GET() {
  const user = await getSessionUser().catch(() => null)
  return NextResponse.json(
    { user: user && user.status === "active" ? user : null },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  )
}
