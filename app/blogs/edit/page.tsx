import type { Metadata } from "next"
import Link from "next/link"
import { PenLine } from "lucide-react"
import { Filter } from "@/components/research/desk/filter"
import { Empty, Heading } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, INPUT, MAIN } from "@/components/research/library/styles"
import { Join } from "@/components/blogs/studio/join"
import { MineRow } from "@/components/blogs/studio/mine"
import { MINE_HREF, type BlogMe, type Choices, type Mine } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "My articles", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

const SHOW: [string, string][] = [["all", "All"], ["published", "Published"], ["drafts", "Drafts"], ["review", "Under review"], ["scheduled", "Scheduled"], ["archived", "Archived"], ["trash", "Trash"]]
const SORT: [string, string][] = [["edited", "Recently edited"], ["created", "Newest"], ["read", "Most read"], ["title", "Title"]]
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export default async function MyArticlesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim().slice(0, 100) : "")
  const view = SHOW.some(([k]) => k === one("show")) ? one("show") : "all"
  const sort = SORT.some(([k]) => k === one("sort")) ? one("sort") : "edited"
  const q = one("q"), category = UUID.test(one("category")) ? one("category") : "", page = Math.min(Math.max(Number(one("page")) || 1, 1), 500)
  const me = await tryUser<BlogMe>("blog_me").catch(() => null)
  if (!me) return <div className={MAIN}><Empty title="The writing studio isn't available right now">Please try again later.</Empty></div>
  if (!me.profile) return <div className={MAIN}><Heading title="Write for KALYAN">Publish articles about astrology, its sources and its practice.</Heading><Join name={me.name} /></div>
  const [mine, choices] = await Promise.all([tryUser<Mine>("blog_mine", { p: { show: view, q: q || null, sort, page, category: category || null } }), tryUser<Choices>("blog_choices")])
  if (!mine) return null
  const href = (p: number) => `${MINE_HREF}?${new URLSearchParams({ show: view, ...(q && { q }), ...(sort !== "edited" && { sort }), ...(category && { category }), page: String(p) })}`
  const stop = me.blocked ? "You can't send in articles at the moment. Your texts stay here." : me.profile.restricted ? "Your profile is restricted at the moment, so articles can't be published." : !me.open ? "New articles are closed at the moment." : null
  const stats: [string, number][] = [["Articles", mine.stats.total], ["Published", mine.stats.published], ["Drafts", mine.stats.drafts], ["Waiting for review", mine.stats.pending], ["Changes requested", mine.stats.revision], ["Reads", mine.stats.reads]]
  return (
    <div className={MAIN}>
      <Heading title="My articles" action={<div className="flex flex-wrap gap-2">{me.manage && <Link href="/admin/blogs" className={btn("plain")}>Blog desk</Link>}{!stop && <Link href="/blogs/write" className={btn()}><PenLine aria-hidden />Write a Blog</Link>}</div>} />
      {stop && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-stone-900">{stop}</p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, n]) => <div key={label} className={`${CARD} flex flex-col-reverse p-4`}><dt className="text-sm text-stone-600">{label}</dt><dd className="font-playfair text-3xl font-semibold tabular-nums text-stone-900">{n}</dd></div>)}
      </dl>
      <Filter path={MINE_HREF} views={SHOW} view={view} />
      <form action={MINE_HREF} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input type="hidden" name="show" value={view} />
        <input key={q} name="q" type="search" defaultValue={q} maxLength={100} aria-label="Search my articles" placeholder="Search by title" className={INPUT} />
        <select key={`c${category}`} name="category" defaultValue={category} aria-label="Category" className={INPUT}><option value="">All categories</option>{choices?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select key={sort} name="sort" defaultValue={sort} aria-label="Sort by" className={INPUT}>{SORT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <button className={btn("plain")}>Show</button>
      </form>
      {mine.items.length ? <ul className="space-y-3">{mine.items.map((a) => <MineRow key={a.id} item={a} />)}</ul> : <Empty title={q || view !== "all" || category ? "Nothing here" : "Your first article starts here"}>{q || view !== "all" || category ? "No article fits this choice." : "Drafts are private. Nobody sees a text before you send it in."}</Empty>}
      <Pager page={page} pages={Math.ceil(mine.total / 10)} previous={href(page - 1)} next={href(page + 1)} />
    </div>
  )
}
