import { notFound } from "next/navigation"
import { Heading } from "@/components/research/library/kit"
import { PostForm } from "@/components/research/my/post-form"
import type { MyPost } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function MyPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = id === "new" ? null : /^[0-9a-f-]{36}$/i.test(id) ? await asUser<MyPost | null>("research_post_mine", { p_id: id }) : notFound()
  if (id !== "new" && !post) notFound()
  return (
    <>
      <Heading title={post ? "Edit article" : "New article"} />
      <PostForm post={post} />
    </>
  )
}
