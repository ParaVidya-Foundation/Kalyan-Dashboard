import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { Tabs } from "@/components/research/library/tabs"
import type { BlogMe } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Blog desk", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** This only decides what to show. Every function behind these pages checks the permission, and the two-step sign-in, itself. */
export default async function BlogDeskLayout({ children }: { children: React.ReactNode }) {
  const me = await tryUser<BlogMe>("blog_me").catch(() => null)
  if (!me?.manage) notFound()
  if (me.needsMfa)
    return (
      <div className={MAIN}>
        <Empty title="Two-step sign-in needed">
          <p>The blog desk opens only after you confirm a code from your authenticator app.</p>
          <Link href="/account/security?next=/admin/blogs" className={btn("primary", "mt-5")}>Confirm or set up</Link>
        </Empty>
      </div>
    )
  return (
    <div className={MAIN}>
      <Tabs label="Blog desk" items={[["/admin/blogs", "Articles"], ["/admin/blogs/reports", "Reports"], ["/admin/blogs/authors", "Authors"], ["/admin/blogs/terms", "Categories and tags"], ["/admin/blogs/settings", "Rules"], ["/admin/blogs/log", "Log"]]} />
      {children}
    </div>
  )
}
