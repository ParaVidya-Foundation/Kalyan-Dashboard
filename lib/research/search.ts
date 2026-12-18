/** The filters of the paper list, as they appear in its address. */
export const FILTERS = ["q", "category", "tag", "type", "licence", "year", "reviewed", "sort", "page"] as const
export type Filters = Partial<Record<(typeof FILTERS)[number], string>>

export function searchHref(filters: Filters, change: Filters = {}): string {
  const query = new URLSearchParams()
  const all: Filters = { ...filters, page: undefined, ...change }
  for (const name of FILTERS) if (all[name]) query.set(name, all[name])
  return query.size ? `/research/research-papers?${query}` : "/research/research-papers"
}

/** What a page got in its address: single, short values only. */
export function filtersOf(params: Record<string, string | string[] | undefined>): Filters {
  return Object.fromEntries(FILTERS.flatMap((name) => {
    const value = [params[name]].flat()[0]?.trim().slice(0, 200)
    return value ? [[name, value]] : []
  }))
}
export const pageOf = (value?: string) => (value && /^\d{1,3}$/.test(value) ? Math.max(Number(value), 1) : 1)
