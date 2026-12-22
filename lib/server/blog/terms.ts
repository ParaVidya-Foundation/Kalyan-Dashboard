import "server-only"
import { textOf, type Doc } from "@/lib/blogs/doc"
import { buildLibrary, ENTRIES } from "@/lib/library"
import { autoLink } from "@/lib/library/autolink"
import { publishedEntries } from "@/lib/server/library"

let library: ReturnType<typeof buildLibrary> | null = null

/** Words of the article that our library explains, in the order they appear. */
export async function termsIn(doc: Doc): Promise<{ slug: string; term: string }[]> {
  library ??= buildLibrary(ENTRIES)
  const open = new Set((await publishedEntries()).map((e) => e.slug))
  const found = autoLink(textOf(doc as never).slice(0, 60_000), library.matcher).flatMap((p) => ("slug" in p && open.has(p.slug) ? [p.slug] : []))
  return found.slice(0, 8).map((slug) => ({ slug, term: library!.bySlug.get(slug)!.term }))
}
