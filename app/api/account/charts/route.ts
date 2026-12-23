import { NextResponse } from "next/server"
import { keep } from "@/lib/server/kundli-cloud"
import { listAccountCharts } from "@/lib/server/profile-data"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Keep a kundli in the account. The same kundli again moves to the top of the list. */
export const POST = (request: Request) => keep(request)

/** The signed-in user's own saved charts (read through RLS), or 401 for guests. */
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" }
  try {
    const charts = await listAccountCharts()
    return charts ? NextResponse.json({ charts }, { headers }) : NextResponse.json({ error: "Sign in first." }, { status: 401, headers })
  } catch {
    return NextResponse.json({ error: "Saved charts are unavailable right now." }, { status: 503, headers })
  }
}
