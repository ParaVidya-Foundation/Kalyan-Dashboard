import Link from "next/link"
import { notFound } from "next/navigation"
import { Heading, StatusPill } from "@/components/research/library/kit"
import { Markdown } from "@/components/research/library/markdown"
import { btn, CARD } from "@/components/research/library/styles"
import type { MyPost } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function DeskArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = /^[0-9a-f-]{36}$/i.test(id) ? await asUser<MyPost | null>("research_post_mine", { p_id: id }) : null
  if (!post) notFound()
  return (
    <>
      <Heading title={<>{post.title}</>} action={<Link href="/admin/research/articles" className={btn("plain")}>Back to articles</Link>}><StatusPill status={post.status} /></Heading>
      <div className={`${CARD} p-6 sm:p-10`}><p className="mb-6 text-lg text-stone-700">{post.summary}</p><Markdown>{post.body}</Markdown></div>
    </>
  )
}
