import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ContactRow } from "@/components/connect/network"
import { Empty, Heading } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, MAIN } from "@/components/research/library/styles"
import type { Card, Found } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { pageOf } from "@/lib/research/search"
import { personHref } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"
import { USERNAME } from "@/lib/usernames"

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ show?: string; page?: string }> }
export const metadata: Metadata = { title: "Network", robots: { index: false } }
export const dynamic = "force-dynamic"
const VIEWS = { followers: "Followers", following: "Following" }

/** Somebody's lists of people, for signed-in members and only if that person shares them. */
export default async function PersonNetworkPage({ params, searchParams }: Props) {
  const [{ username: slug }, { show, page: at }] = await Promise.all([params, searchParams])
  if (!USERNAME.test(slug)) notFound()
  if (!(await getMe())) redirect(`/login?next=${encodeURIComponent(personHref(slug))}`)
  const view = show && Object.hasOwn(VIEWS, show) ? (show as keyof typeof VIEWS) : "followers"
  const page = pageOf(at)
  const list = await asUser<(Found<Card> & { name: string; shown: number }) | null>("connect_lists", { p_slug: slug, p_view: view, p_page: page })
  if (!list) notFound()
  const href = (v: string, n = 1) => `${personHref(slug)}/network?show=${v}${n > 1 ? `&page=${n}` : ""}`
  return (
    <div className={MAIN}>
      <Heading title={<>{list.name}</>} action={<Link href={personHref(slug)} className={btn("plain")}><T>View profile</T></Link>} />
      <nav className="flex flex-wrap gap-2">{Object.entries(VIEWS).map(([k, text]) => <Link key={k} href={href(k)} aria-current={k === view ? "page" : undefined} className={btn(k === view ? "primary" : "plain")}><T>{text}</T></Link>)}</nav>
      {list.items.length ? <ul className={`${CARD} divide-y divide-stone-200`}>{list.items.map((p) => <ContactRow key={p.id} person={p} />)}</ul> : <Empty title="Nobody to show" />}
      {list.total > list.shown && <p className="text-sm text-stone-600"><T>Some people keep their profile private and aren't listed.</T></p>}
      <Pager page={page} pages={Math.ceil(list.shown / 30)} previous={href(view, page - 1)} next={href(view, page + 1)} />
    </div>
  )
}
