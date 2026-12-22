import Link from "next/link"
import { Heading, Empty, Pill, When } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, INPUT, LINK } from "@/components/research/library/styles"
import { BlogStatus } from "@/components/blogs/studio/mine"
import { STATUS, type Choices, type DeskItem, type Overview } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

const VIEWS: [string, string][] = [["all", "All"], ["pending", "Waiting for review"], ["live", "Published"], ["reported", "Reported"], ["featured", "Featured"], ["trash", "Trash"], ...Object.entries(STATUS).filter(([k]) => k !== "published")]
const SORT: [string, string][] = [["edited", "Recently edited"], ["waiting", "Waiting longest"], ["read", "Most read"], ["title", "Title"]]
const KEEP = { status: /^[a-z]{2,12}$/, q: /^.{1,100}$/s, author: /^[a-z0-9._-]{1,120}$/, category: /^[0-9a-f-]{36}$/, from: /^\d{4}-\d{2}-\d{2}$/, to: /^\d{4}-\d{2}-\d{2}$/, sort: /^[a-z]{2,12}$/ } as const

export default async function DeskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams
  const f = Object.fromEntries(Object.entries(KEEP).flatMap(([k, ok]) => (typeof raw[k] === "string" && ok.test((raw[k] as string).trim()) && !(/^(from|to)$/.test(k) && Number.isNaN(Date.parse(raw[k] as string))) ? [[k, (raw[k] as string).trim()]] : []))) as Partial<Record<keyof typeof KEEP, string>>
  const page = Math.min(Math.max(Math.trunc(Number(raw.page)) || 1, 1), 500)
  const [o, list, choices] = await Promise.all([asUser<Overview>("blog_overview"), asUser<{ total: number; items: DeskItem[] }>("blog_desk", { p: { ...f, page } }), asUser<Choices>("blog_choices")])
  const href = (change: Record<string, string>) => `/admin/blogs?${new URLSearchParams({ ...f, ...change })}`
  const stats: [string, number, string?][] = [["Articles", o.total, "all"], ["Waiting for review", o.pending, "pending"], ["Published", o.published, "live"], ["Drafts", o.drafts, "draft"], ["Scheduled", o.scheduled, "scheduled"], ["Not accepted", o.rejected, "rejected"], ["Reported", o.reported, "reported"], ["Reads", o.reads], ["Reads in 30 days", o.reads30], ["Active authors", o.authors]]
  const select = (name: string, label: string, value: string | undefined, options: [string, string][]) => <label className="space-y-1 text-sm font-medium text-stone-800">{label}<select key={value} name={name} defaultValue={value ?? options[0][0]} className={INPUT}>{options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
  return (
    <>
      <Heading title="Blog desk" />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([label, n, status]) => <div key={label} className={`${CARD} relative flex flex-col-reverse p-4`}><dt className="text-sm text-stone-600">{status ? <Link href={`/admin/blogs?status=${status}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">{label}</Link> : label}</dt><dd className="font-playfair text-3xl font-semibold tabular-nums text-stone-900">{n}</dd></div>)}
      </dl>
      {o.popular.length > 0 && <section aria-labelledby="popular"><h2 id="popular" className="font-playfair text-xl font-semibold">Most read in 30 days</h2><ol className="mt-3 list-decimal space-y-1 pl-6 text-sm">{o.popular.map((a) => <li key={a.id}><Link href={`/admin/blogs/${a.id}`} className={LINK}>{a.title}</Link> <span className="text-stone-600">({a.reads})</span></li>)}</ol></section>}
      <form action="/admin/blogs" className={`${CARD} grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <label className="space-y-1 text-sm font-medium text-stone-800">Title, address or author<input key={f.q} name="q" type="search" defaultValue={f.q} maxLength={100} className={INPUT} /></label>
        {select("status", "Status", f.status, VIEWS)}
        {select("category", "Category", f.category, [["", "All categories"], ...choices.categories.map((c): [string, string] => [c.id, c.name])])}
        {select("sort", "Sort by", f.sort, SORT)}
        <label className="space-y-1 text-sm font-medium text-stone-800">Author&apos;s username<input key={f.author} name="author" defaultValue={f.author} maxLength={120} className={INPUT} /></label>
        <label className="space-y-1 text-sm font-medium text-stone-800">Edited from<input key={f.from} name="from" type="date" defaultValue={f.from} className={INPUT} /></label>
        <label className="space-y-1 text-sm font-medium text-stone-800">Edited until<input key={f.to} name="to" type="date" defaultValue={f.to} className={INPUT} /></label>
        <div className="flex gap-2"><button className={btn()}>Show</button><Link href="/admin/blogs" className={btn("plain")}>Clear</Link></div>
      </form>
      <p role="status" className="text-sm text-stone-600">{list.total} {list.total === 1 ? "article" : "articles"}</p>
      {list.items.length ? (
        <ul className="space-y-3">
          {list.items.map((a) => (
            <li key={a.id} className={`${CARD} flex flex-wrap items-start justify-between gap-4 p-4`}>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap gap-2"><BlogStatus status={a.status} />{a.featured && <Pill tone="bg-amber-50 text-amber-900 ring-amber-300">Featured</Pill>}{a.deleted && <Pill>In the trash</Pill>}{a.live && a.live.version !== a.version && <Pill>Newer than the published text</Pill>}{a.reports > 0 && <Pill tone="bg-red-50 text-red-900 ring-red-200">{a.reports} open {a.reports === 1 ? "report" : "reports"}</Pill>}</div>
                <h2 className="break-words font-playfair text-lg font-semibold"><Link href={`/admin/blogs/${a.id}`} className="underline-offset-4 hover:underline">{a.title || "Untitled"}</Link></h2>
                <p className="text-sm text-stone-600"><Link href={href({ author: a.authorSlug, page: "1" })} className={LINK}>{a.author}</Link>{a.category && ` · ${a.category}`} · {a.reads} reads · {a.submittedAt && ["submitted", "review"].includes(a.status) ? <>sent in <When at={a.submittedAt} time /></> : <>edited <When at={a.updatedAt} time /></>}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title="No articles" />}
      <Pager page={page} pages={Math.ceil(list.total / 20)} previous={href({ page: String(page - 1) })} next={href({ page: String(page + 1) })} />
    </>
  )
}
