import Link from "next/link"
import { redirect } from "next/navigation"
import { PersonView } from "@/components/connect/person-view"
import { Empty } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import type { Person } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { articlesBy } from "@/lib/server/blog/read"
import { loadMe } from "@/lib/server/connect/me"
import { asUser } from "@/lib/server/research/db"

type Props = { searchParams: Promise<{ as?: string }> }
export const dynamic = "force-dynamic"
const AS = { guest: [0, "Anyone"], member: [1, "A signed-in member"], follower: [2, "One of your followers"] } as const
type As = keyof typeof AS

/** The owner's profile exactly as the database would send it to someone else. */
export default async function PreviewPage({ searchParams }: Props) {
  const me = await loadMe()
  if (!me?.profile) redirect("/account/professional")
  const asked = (await searchParams).as
  const as: As = asked && Object.hasOwn(AS, asked) ? (asked as As) : "guest"
  const p = await asUser<Person | { hidden: true } | null>("connect_preview", { p_level: AS[as][0] })
  const choose = (
    <nav aria-label="Preview as" className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-stone-700"><T>See your profile as:</T></span>
      {(Object.keys(AS) as As[]).map((k) => (
        <Link key={k} href={`/account/professional/preview?as=${k}`} aria-current={k === as ? "page" : undefined} className={btn(k === as ? "primary" : "plain", "min-h-9")}><T>{AS[k][1]}</T></Link>
      ))}
    </nav>
  )
  if (!p || "hidden" in p) return <div className="space-y-6">{choose}<Empty title="They can't see your profile"><T>Change who can see it under Privacy.</T></Empty></div>
  return <PersonView p={p} blogs={await articlesBy(p.slug)} signedIn={as !== "guest"} preview={<div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">{choose}<p className="text-sm text-amber-950"><T>This is a preview. Only what this visitor may see was sent to this page.</T></p></div>} />
}
