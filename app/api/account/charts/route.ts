import { NextResponse } from "next/server"
import { listAccountCharts } from "@/lib/server/profile-data"

export const dynamic = "force-dynamic"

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
