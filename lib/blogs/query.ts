/** What the public list can be asked for, read from the address. Anything else is ignored. */
export type BlogFilters = { q?: string; category?: string; tag?: string; author?: string; sort?: "popular" | "relevance"; page: number }

const NAME = /^[a-z0-9]+([-_.][a-z0-9]+)*$/
export function readFilters(raw: Record<string, string | string[] | undefined>): BlogFilters {
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "")
  const name = (k: string) => (one(k).length <= 100 && NAME.test(one(k)) ? one(k) : undefined)
  const q = one("q").replace(/\s+/g, " ").slice(0, 200) || undefined
  const sort = one("sort") === "popular" ? "popular" : one("sort") === "relevance" && q ? "relevance" : undefined
  return { q, category: name("category"), tag: name("tag"), author: name("author"), sort, page: Math.min(Math.max(Math.trunc(Number(one("page"))) || 1, 1), 500) }
}
export function blogsHref(f: Partial<BlogFilters>, change: Partial<BlogFilters> = {}): string {
  const all = { ...f, page: undefined, ...change }
  const p = new URLSearchParams()
  for (const k of ["q", "category", "tag", "author", "sort"] as const) if (all[k]) p.set(k, all[k]!)
  if (all.page && all.page > 1) p.set("page", String(all.page))
  return p.size ? `/blogs?${p}` : "/blogs"
}
