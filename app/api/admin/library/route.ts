import { revalidatePath } from "next/cache"
import { NextResponse } from "next/server"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { applyEdit, editSchema, getLibraryEditor, listEditorRows, listRevisions } from "@/lib/server/library"
import { fromThisSite } from "@/lib/server/origin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }

/** GET /api/admin/library[?slug=…]: every edited entry, or one entry's revisions. Needs `library.manage`. */
export async function GET(request: Request) {
  if (!(await getLibraryEditor().catch(() => null))) return jsonError("Not found.", 404)
  const slug = new URL(request.url).searchParams.get("slug")
  try {
    if (slug) return NextResponse.json({ revisions: await listRevisions(slug) }, { headers })
    return NextResponse.json({ rows: await listEditorRows() }, { headers })
  } catch (error) {
    console.error("[library]", error)
    return jsonError("The library database is unavailable. Has the knowledge-library migration been applied?", 503)
  }
}

/** POST /api/admin/library: {action: draft | publish | hide | unhide | revert, entry | slug}. Needs `library.manage`. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const editor = await getLibraryEditor().catch(() => null)
  if (!editor) return jsonError("Not found.", 404)
  const parsed = await parseJson(request, editSchema)
  if ("response" in parsed) return parsed.response
  try {
    await applyEdit(parsed.data, editor.id)
    if (parsed.data.action !== "draft") {
      revalidatePath("/education/library", "layout")
      revalidatePath("/sitemap.xml")
    }
    return NextResponse.json({ ok: true }, { headers })
  } catch (error) {
    console.error("[library]", error)
    return jsonError("That change couldn't be saved. Please try again.", 503)
  }
}
