import type { Metadata } from "next"
import Link from "next/link"
import { PenLine } from "lucide-react"
import { Empty, Heading } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { Join } from "@/components/blogs/studio/join"
import { askFor, Dashboard, readView } from "@/components/blogs/studio/dashboard"
import { type BlogMe, type Choices, type Mine } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "My articles", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

const SHOW: [string, string][] = [["all", "All"], ["published", "Published"], ["drafts", "Drafts"], ["review", "Under review"], ["scheduled", "Scheduled"], ["archived", "Archived"], ["trash", "Trash"]]
const SORT: [string, string][] = [["edited", "Recently edited"], ["created", "Newest"], ["read", "Most read"], ["title", "Title"]]

export default async function MyArticlesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = readView(await searchParams, SHOW, SORT)
  const me = await tryUser<BlogMe>("blog_me").catch(() => null)
  if (!me) return <div className={MAIN}><Empty title="The writing studio isn't available right now">Please try again later.</Empty></div>
  if (!me.profile) return <div className={MAIN}><Heading title="Write for KALYAN">Publish articles about astrology, its sources and its practice.</Heading><Join name={me.name} /></div>
  const [mine, choices] = await Promise.all([tryUser<Mine>("blog_mine", askFor(asked)), tryUser<Choices>("blog_choices")])
  if (!mine) return null
  const stop = me.blocked ? "You can't send in articles at the moment. Your texts stay here." : me.profile.restricted ? "Your profile is restricted at the moment, so articles can't be published." : !me.open ? "New articles are closed at the moment." : null
  const stats: [string, number][] = [["Articles", mine.stats.total], ["Published", mine.stats.published], ["Drafts", mine.stats.drafts], ["Waiting for review", mine.stats.pending], ["Changes requested", mine.stats.revision], ["Reads", mine.stats.reads]]
  return (
    <div className={MAIN}>
      <Heading title="My articles" action={<div className="flex flex-wrap gap-2">{me.manage && <Link href="/admin/blogs" className={btn("plain")}>Blog desk</Link>}{!stop && <Link href="/blogs/write" className={btn()}><PenLine aria-hidden />Write a Blog</Link>}</div>} />
      {stop && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-stone-900">{stop}</p>}
      <Dashboard show={SHOW} sort={SORT} asked={asked} stats={stats} items={mine.items} total={mine.total} choices={choices} />
    </div>
  )
}
