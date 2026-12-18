import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { Tabs } from "@/components/research/library/tabs"
import { can } from "@/lib/research/types"
import { getMe } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Editorial desk", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** This only decides what to show. Every function behind these pages checks the permission, and the two-step sign-in, itself. */
export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe()
  if (!can(me, "research.moderate")) notFound()
  if (me!.needsMfa)
    return (
      <div className={MAIN}>
        <Empty title="Two-step sign-in needed">
          <p>The editorial desk opens only after you confirm a code from your authenticator app.</p>
          <Link href="/account/security?next=/admin/research" className={btn("primary", "mt-5")}>Confirm or set up</Link>
        </Empty>
      </div>
    )
  const tabs: [string, string, string][] = [
    ["/admin/research", "Overview", "research.moderate"], ["/admin/research/papers", "Papers", "research.moderate"], ["/admin/research/articles", "Articles", "research.moderate"], ["/admin/research/reports", "Reports", "research.moderate"],
    ["/admin/research/projects", "Projects", "research.moderate"],
    ["/admin/research/people", "People", "research.people"], ["/admin/research/verification", "Checks", "research.people"], ["/admin/research/appeals", "Appeals", "research.people"], ["/admin/research/terms", "Subjects and tags", "research.edit"], ["/admin/research/settings", "Settings and policies", "research.settings"], ["/admin/research/log", "Log", "audit.read"],
  ]
  return (
    <div className={MAIN}>
      <Tabs label="Editorial desk" items={tabs.filter(([, , p]) => can(me, p)).map(([href, text]) => [href, text])} />
      {children}
    </div>
  )
}
