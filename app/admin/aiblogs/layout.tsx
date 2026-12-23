import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import type { BlogMe } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Manage AI Blogs", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** Only the administrators listed in the database. This decides what to show; every function behind these pages asks again (private.ai_blog_must). */
export default async function AiDeskLayout({ children }: { children: React.ReactNode }) {
  const me = await tryUser<BlogMe>("ai_blog_me").catch(() => null)
  if (!me?.manage) notFound()
  if (me.needsMfa)
    return (
      <div className={MAIN}>
        <Empty title="Two-step sign-in needed">
          <p>AI Blogs can be managed only after you confirm a code from your authenticator app.</p>
          <Link href="/account/security?next=/admin/aiblogs" className={btn("primary", "mt-5")}>Confirm or set up</Link>
        </Empty>
      </div>
    )
  return children
}
