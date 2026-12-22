"use client"

import { useRef } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { btn, INPUT } from "@/components/research/library/styles"
import { blogsHref, readFilters, type BlogFilters } from "@/lib/blogs/query"
import type { Facets } from "@/lib/blogs/types"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** A plain form, so it also works before the scripts have loaded. */
export function BlogSearch({ filters: f, facets }: { filters: BlogFilters; facets: Facets }) {
  const tr = useTr()
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const submit = () => router.push(blogsHref(readFilters(Object.fromEntries(new FormData(form.current!)) as Record<string, string>)), { scroll: false })
  const select = (name: "category" | "sort", label: string, value: string, options: [string, string][]) => (
    <select key={`${name}${value}`} name={name} defaultValue={value} aria-label={label} onChange={submit} className={cn(INPUT, "min-h-12 rounded-full sm:w-52")}>{options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
  )
  return (
    <form ref={form} action="/blogs" role="search" onSubmit={(e) => (e.preventDefault(), submit())} className="flex flex-col gap-2 sm:flex-row">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-stone-500" aria-hidden />
        <input key={f.q} name="q" type="search" defaultValue={f.q} maxLength={200} aria-label={tr("Search articles")} placeholder={tr("Search articles")} className={cn(INPUT, "min-h-12 rounded-full pl-11")} />
      </div>
      {f.author && <input type="hidden" name="author" value={f.author} />}
      {f.tag && <input type="hidden" name="tag" value={f.tag} />}
      {select("category", tr("Category"), f.category ?? "", [["", tr("All categories")], ...facets.categories.map((c): [string, string] => [c.slug, tr(c.name)])])}
      {select("sort", tr("Sort by"), f.sort ?? "", [["", tr("Newest")], ["popular", tr("Most read")], ["relevance", tr("Best match")]])}
      <button className={btn("primary", "min-h-12")}>{tr("Search")}</button>
    </form>
  )
}
