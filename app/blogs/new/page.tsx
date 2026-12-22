import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { StudioLoader } from "@/components/blogs/studio/loader"
import type { BlogMe, Choices } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "New article", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NewArticlePage() {
  const [me, choices] = await Promise.all([tryUser<BlogMe>("blog_me").catch(() => null), tryUser<Choices>("blog_choices").catch(() => null)])
  // The writing page explains what is missing.
  if (!me?.profile || !choices || me.blocked || me.profile.restricted || !(me.open || me.manage)) redirect("/blogs/write")
  return <StudioLoader me={me} choices={choices} article={null} />
}
