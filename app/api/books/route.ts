import { NextResponse } from "next/server"
import { jsonError } from "@/lib/api-helpers"
import { selectModel } from "@/lib/server/books/providers"
import { createBookStore } from "@/lib/server/books/store"
import { isSupabaseConfigured } from "@/lib/server/env"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/books: the books whose text can be asked about; none while the chat has no model. Public; contains no book text. */
export async function GET() {
  if (!isSupabaseConfigured() || !selectModel()) return NextResponse.json({ books: [] })
  try {
    const books = (await createBookStore().books()).map(({ slug, title, author, pages, subjects }) => ({ slug, title, author, pages, subjects }))
    return NextResponse.json({ books }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } })
  } catch (error) {
    console.error("[books]", error)
    return jsonError("The library is unavailable right now.", 503)
  }
}
