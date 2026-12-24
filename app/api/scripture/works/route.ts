import { NextResponse } from "next/server"
import { jsonError } from "@/lib/api-helpers"
import { verseTotal } from "@/lib/scripture/refs"
import { readCatalogue } from "@/lib/server/scripture/store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/scripture/works: the scriptures whose text is loaded from an online source and may be read by everyone. Contains no text. */
export async function GET() {
  try {
    const { works, editions } = await readCatalogue()
    const loaded = works.flatMap((w) => {
      const mine = editions.filter((e) => e.work === w.slug)
      return mine.length ? [{ slug: w.slug, title: w.title, titleSa: w.titleSa, chapters: w.chapters.length, verses: verseTotal(w.chapters), editions: mine.length }] : []
    })
    return NextResponse.json({ works: loaded }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } })
  } catch (error) {
    console.error("[scripture]", error)
    return jsonError("The scripture library is unavailable right now. Please try again later.", 503)
  }
}
