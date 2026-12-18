"use client"

import { useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Search, SlidersHorizontal } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { searchHref, type Filters } from "@/lib/research/search"
import { LICENCES, RESEARCH_TYPES, type Facets } from "@/lib/research/types"
import { SelectField } from "./kit"
import { btn, INPUT, LINK } from "./styles"

/** A plain form, so it also works before the scripts have loaded. */
export function PaperSearch({ filters, facets }: { filters: Filters; facets: Facets }) {
  const tr = useTr()
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const submit = () => router.push(searchHref({}, Object.fromEntries(new FormData(form.current!)) as Filters), { scroll: false })
  const any: [string, string] = ["", tr("All")]
  const now = new Date().getUTCFullYear()
  const years = Array.from({ length: now - 2025 }, (_, i) => String(now - i))
  const active = (["category", "tag", "type", "licence", "year", "reviewed"] as const).filter((k) => filters[k]).length
  const select = (name: keyof Filters, label: string, options: [string, string][]) => <SelectField key={`${name}${filters[name]}`} name={name} label={label} defaultValue={filters[name] ?? ""} options={options} onChange={submit} />
  return (
    <form ref={form} action="/research/research-papers" role="search" onSubmit={(e) => (e.preventDefault(), submit())} className="space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-stone-500" aria-hidden />
          <input key={filters.q} name="q" type="search" defaultValue={filters.q} maxLength={200} aria-label={tr("Search papers")} placeholder={tr("Title, author, keyword…")} className={`${INPUT} min-h-12 rounded-full pl-11`} />
        </div>
        <button className={btn("primary", "min-h-12")}>{tr("Search")}</button>
      </div>
      {filters.tag && <input type="hidden" name="tag" value={filters.tag} />}
      <details open={active > 0}>
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-stone-700 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4" aria-hidden />{active ? tr("Filters ({n})", { n: active }) : tr("Filters")}
        </summary>
        <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {select("category", tr("Subject"), [any, ...facets.categories.map((c): [string, string] => [c.slug, `${tr(c.name)} (${c.count})`])])}
          {select("type", tr("Type of research"), [any, ...Object.entries(RESEARCH_TYPES).map(([k, v]): [string, string] => [k, tr(v)])])}
          {select("reviewed", tr("Review"), [any, ["1", tr("Peer reviewed only")]])}
          {select("year", tr("Year"), [any, ...years.map((y): [string, string] => [y, y])])}
          {select("licence", tr("Licence"), [any, ...Object.entries(LICENCES).map(([k, v]): [string, string] => [k, v.name])])}
          {select("sort", tr("Sort by"), [["", tr("Newest")], ["relevance", tr("Best match")], ["read", tr("Most read")], ["title", tr("Title")]])}
        </div>
        {active > 0 && <Link href={searchHref({ q: filters.q, sort: filters.sort })} className={`${LINK} mt-3 inline-block text-sm`}>{tr("Clear filters")}</Link>}
      </details>
    </form>
  )
}

/** Links are ready-made, so this works in server components too. */
export function Pager({ page, pages, previous, next }: { page: number; pages: number; previous: string; next: string }) {
  const tr = useTr()
  if (pages < 2) return null
  return (
    <nav aria-label={tr("Pages")} className="flex flex-wrap items-center justify-center gap-4 text-sm text-stone-700">
      {page > 1 && <Link rel="prev" href={previous} className={btn("plain")}>{tr("Previous")}</Link>}
      <span>{tr("Page {n} of {total}", { n: page, total: pages })}</span>
      {page < pages && <Link rel="next" href={next} className={btn("plain")}>{tr("Next")}</Link>}
    </nav>
  )
}
