import { NextResponse } from "next/server"
import { publishedContent } from "@/lib/server/numerology"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/numerology/content: the published interpretations. The same for everybody, and nothing personal. The grid is calculated in the browser. */
export async function GET() {
  return NextResponse.json(await publishedContent(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600" } })
}
