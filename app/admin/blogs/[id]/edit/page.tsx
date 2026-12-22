import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { StudioLoader } from "@/components/blogs/studio/loader"
import { editHref, type BlogMe, type Choices, type Editing } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

/** An administrator changing somebody's text: saved only on purpose, with the author told and their own text kept. */
export default async function DeskEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [me, choices, article] = await Promise.all([asUser<BlogMe>("blog_me"), asUser<Choices>("blog_choices"), asUser<Editing>("blog_editor", { p_id: id }).catch(() => null)])
  if (!article) notFound()
  if (article.own) redirect(editHref(id))
  return <div className="-mx-4 sm:-mx-6"><StudioLoader me={me} choices={choices} article={article} /></div>
}
