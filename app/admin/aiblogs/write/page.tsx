import { StudioLoader } from "@/components/blogs/studio/loader"
import type { BlogMe, Choices } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

/** The editor, with an empty article. */
export default async function WriteAiBlogPage() {
  const [me, choices] = await Promise.all([tryUser<BlogMe>("ai_blog_me").catch(() => null), tryUser<Choices>("ai_blog_choices").catch(() => null)])
  return me && choices ? <StudioLoader desk="ai" me={me} choices={choices} article={null} /> : null
}
