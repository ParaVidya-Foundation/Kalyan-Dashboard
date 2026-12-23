import Link from "next/link"
import { PenLine } from "lucide-react"
import { askFor, Dashboard, readView } from "@/components/blogs/studio/dashboard"
import { Heading } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { DESKS } from "@/lib/blogs/desks"
import type { AiMine, Choices } from "@/lib/blogs/types"
import { ResearchError, tryUser } from "@/lib/server/research/db"

const SHOW: [string, string][] = [["all", "All"], ["published", "Published"], ["drafts", "Drafts"], ["scheduled", "Scheduled"], ["archived", "Archived"], ["trash", "Trash"]]
const SORT: [string, string][] = [["edited", "Recently edited"], ["created", "Newest"], ["title", "Title"]]
/** The layout says why somebody can't be here; a page is asked for at the same time and stays quiet. */
const quiet = (e: unknown) => (e instanceof ResearchError ? null : Promise.reject(e))

export default async function AiDeskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = readView(await searchParams, SHOW, SORT)
  const [all, choices] = await Promise.all([tryUser<AiMine>("ai_blog_mine", askFor(asked)).catch(quiet), tryUser<Choices>("ai_blog_choices").catch(quiet)])
  if (!all) return null
  const stats: [string, number][] = [["Articles", all.stats.total], ["Published", all.stats.published], ["Drafts", all.stats.drafts], ["Scheduled", all.stats.scheduled]]
  return (
    <div className={MAIN}>
      <Heading title="AI Blogs" action={<div className="flex flex-wrap gap-2"><Link href={DESKS.ai.list} className={btn("plain")}>See the page</Link><Link href={DESKS.ai.write} className={btn()}><PenLine aria-hidden />Write an AI blog</Link></div>}>Articles for the AI Blogs page. All its administrators share them.</Heading>
      <Dashboard desk="ai" show={SHOW} sort={SORT} asked={asked} stats={stats} items={all.items} total={all.total} choices={choices} />
    </div>
  )
}
