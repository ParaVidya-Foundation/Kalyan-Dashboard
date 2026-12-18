import { NextResponse } from "next/server"
import { publishedOverrides } from "@/lib/server/library"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * GET /api/library: entries published by library editors, layered by the client over the entries
 * in the repository. Public content, cached briefly at the edge. Always 200: an empty list means
 * "use the repository's entries".
 */
export async function GET() {
  const overrides = (await publishedOverrides()).map(({ entry, hidden }) => ({ entry, hidden }))
  return NextResponse.json({ overrides }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } })
}
