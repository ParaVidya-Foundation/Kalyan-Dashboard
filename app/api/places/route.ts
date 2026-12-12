import { NextResponse } from "next/server"
import { searchPlaces } from "@/lib/places"

export const runtime = "nodejs"

/** GET /api/places?q=pune — birthplace search with coordinates and IANA time zone. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 100) ?? ""
  if (q.trim().length < 2) return NextResponse.json({ results: [] })
  const results = searchPlaces(q, 8)
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" } },
  )
}
