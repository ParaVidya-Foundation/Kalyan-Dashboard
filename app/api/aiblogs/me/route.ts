import type { BlogMe } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"
import { answer, ok } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET: whether to show the way to the AI Blogs desk. It opens nothing: the desk and every function behind it ask again. */
export const GET = () => answer(async () => ok({ manage: !!(await asUser<BlogMe | null>("ai_blog_me").catch(() => null))?.manage }))
