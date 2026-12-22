import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Empty, Heading } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { Join } from "@/components/blogs/studio/join"
import { StudioLoader } from "@/components/blogs/studio/loader"
import { MINE_HREF, type BlogMe, type Choices } from "@/lib/blogs/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Write a blog", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The editor, with an empty article. The writer's own articles are at /blogs/edit. */
export default async function WritePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // The list used to be here, and notifications in the database still lead to it (/blogs/write?show=trash).
  const { show } = await searchParams
  if (typeof show === "string") redirect(`${MINE_HREF}?show=${encodeURIComponent(show)}`)
  const [me, choices] = await Promise.all([tryUser<BlogMe>("blog_me").catch(() => null), tryUser<Choices>("blog_choices").catch(() => null)])
  if (!me || !choices) return <div className={MAIN}><Empty title="The writing studio isn't available right now">Please try again later.</Empty></div>
  if (!me.profile) return <div className={MAIN}><Heading title="Write for KALYAN">Publish articles about astrology, its sources and its practice.</Heading><Join name={me.name} /></div>
  const stop = whyNot(me)
  if (stop) return <div className={MAIN}><Empty title={stop}><Link href={MINE_HREF} className={btn("plain")}>My articles</Link></Empty></div>
  return <StudioLoader me={me} choices={choices} article={null} />
}

function whyNot(me: BlogMe) {
  if (me.blocked) return "You can't send in articles at the moment. Your texts stay here."
  if (me.profile?.restricted) return "Your profile is restricted at the moment, so articles can't be published."
  return me.open || me.manage ? null : "New articles are closed at the moment."
}
