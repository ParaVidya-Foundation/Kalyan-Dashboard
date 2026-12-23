import { Filter } from "@/components/research/desk/filter"
import { Empty } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, INPUT } from "@/components/research/library/styles"
import { DESKS, type DeskName } from "@/lib/blogs/desks"
import type { Choices, MineItem } from "@/lib/blogs/types"
import { MineRow } from "./mine"

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
type Pairs = [string, string][]

/** What the address asks for; anything unknown is ignored. */
export function readView(raw: Record<string, string | string[] | undefined>, show: Pairs, sort: Pairs) {
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim().slice(0, 100) : "")
  return {
    view: show.some(([k]) => k === one("show")) ? one("show") : "all", by: sort.some(([k]) => k === one("sort")) ? one("sort") : "edited",
    q: one("q"), category: UUID.test(one("category")) ? one("category") : "", page: Math.min(Math.max(Number(one("page")) || 1, 1), 500),
  }
}
export const askFor = ({ view, by, q, category, page }: ReturnType<typeof readView>) => ({ p: { show: view, q: q || null, sort: by, page, category: category || null } })

/** Numbers, search and rows of a writer's articles: the same at /blogs/edit and /admin/aiblogs. */
export function Dashboard({ desk = "blog", show, sort, asked, stats, items, total, choices }: {
  desk?: DeskName; show: Pairs; sort: Pairs; asked: ReturnType<typeof readView>; stats: [string, number][]; items: MineItem[]; total: number; choices: Choices | null
}) {
  const { view, by, q, category, page } = asked
  const path = DESKS[desk].mine
  const to = (p: number) => `${path}?${new URLSearchParams({ show: view, ...(q && { q }), ...(by !== "edited" && { sort: by }), ...(category && { category }), page: String(p) })}`
  return (
    <>
      <dl className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${stats.length > 4 ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        {stats.map(([label, n]) => <div key={label} className={`${CARD} flex flex-col-reverse p-4`}><dt className="text-sm text-stone-600">{label}</dt><dd className="font-playfair text-3xl font-semibold tabular-nums text-stone-900">{n}</dd></div>)}
      </dl>
      <Filter path={path} views={show} view={view} />
      <form action={path} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input type="hidden" name="show" value={view} />
        <input key={q} name="q" type="search" defaultValue={q} maxLength={100} aria-label="Search my articles" placeholder="Search by title" className={INPUT} />
        <select key={`c${category}`} name="category" defaultValue={category} aria-label="Category" className={INPUT}><option value="">All categories</option>{choices?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select key={by} name="sort" defaultValue={by} aria-label="Sort by" className={INPUT}>{sort.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <button className={btn("plain")}>Show</button>
      </form>
      {items.length ? <ul className="space-y-3">{items.map((a) => <MineRow key={a.id} item={a} desk={desk} />)}</ul> : <Empty title={q || view !== "all" || category ? "Nothing here" : "Your first article starts here"}>{q || view !== "all" || category ? "No article fits this choice." : "Drafts are private. Nobody sees a text before you send it in."}</Empty>}
      <Pager page={page} pages={Math.ceil(total / 10)} previous={to(page - 1)} next={to(page + 1)} />
    </>
  )
}
