import { notFound } from "next/navigation"
import { z } from "zod"
import { StudioLoader } from "@/components/blogs/studio/loader"
import type { BlogMe, Choices, Editing } from "@/lib/blogs/types"
import { ResearchError, tryUser } from "@/lib/server/research/db"

export default async function EditAiBlogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [me, choices] = await Promise.all([tryUser<BlogMe>("ai_blog_me").catch(() => null), tryUser<Choices>("ai_blog_choices").catch(() => null)])
  // Without the rights the layout has the word.
  if (!me || !choices) return null
  const article = await tryUser<Editing>("ai_blog_editor", { p_id: id }).catch((e) => (e instanceof ResearchError && e.status < 500 ? null : Promise.reject(e)))
  if (!article) notFound()
  return <StudioLoader desk="ai" me={me} choices={choices} article={article} />
}
