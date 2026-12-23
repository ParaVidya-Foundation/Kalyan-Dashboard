import type { Metadata } from "next"
import { Empty } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import { Tabs } from "@/components/research/library/tabs"
import { T } from "@/lib/i18n"
import { can } from "@/lib/research/types"
import { getMe } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "My research", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The middleware sends guests to /login; the database refuses everything else they might try. */
export default async function MyLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe()
  return (
    <div className={MAIN}>
      {me ? (
        <>
          <Tabs label="My research" items={[["/research/my", "Overview"], ["/research/my/library", "Saved and history"], ...(can(me, "research.moderate") ? [["/admin/research", "Editorial desk"] as [string, string]] : [])]} />
          {children}
        </>
      ) : (
        <Empty title="Paper submission opens soon"><T>{"The editorial desk isn't connected yet. Please come back later."}</T></Empty>
      )}
    </div>
  )
}
