import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { StudioLoader } from "@/components/blogs/studio/loader"
import { MINE_HREF, type BlogMe, type Choices, type Editing } from "@/lib/blogs/types"
import { ResearchError, tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Edit article", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [me, choices, article] = await Promise.all([
    tryUser<BlogMe>("blog_me"),
    tryUser<Choices>("blog_choices"),
    // Somebody else's article and one that doesn't exist look the same.
    tryUser<Editing>("blog_editor", { p_id: id }).catch((e) => (e instanceof ResearchError && e.status < 500 ? null : Promise.reject(e))),
  ])
  if (!me || !choices) redirect(MINE_HREF)
  if (!article) notFound()
  return <StudioLoader me={me} choices={choices} article={article} />
}
