import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ContactRow } from "@/components/connect/network"
import { NetworkTabs } from "@/components/connect/tabs"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, MAIN } from "@/components/research/library/styles"
import type { Network, NetworkView } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { pageOf } from "@/lib/research/search"
import { loadMe } from "@/lib/server/connect/me"
import { tryUser } from "@/lib/server/research/db"

type Props = { params: Promise<{ view?: string[] }>; searchParams: Promise<{ page?: string }> }
export const metadata: Metadata = { title: "My network", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"
const VIEWS: Record<string, [NetworkView, string]> = {
  "": ["followers", "No followers yet"], followers: ["followers", "No followers yet"], following: ["following", "You follow nobody yet"], blocked: ["blocked", "You have blocked nobody"],
}

export default async function NetworkPage({ params, searchParams }: Props) {
  const at = (await params).view?.join("/") ?? ""
  if (!Object.hasOwn(VIEWS, at)) notFound()
  const [view, none] = VIEWS[at]
  const page = pageOf((await searchParams).page)
  const [me, list] = await Promise.all([loadMe(), tryUser<Network>("connect_network", { p_view: view, p_page: page }).catch(() => null)])
  const href = (n: number) => `/network${at && `/${at}`}${n > 1 ? `?page=${n}` : ""}`
  return (
    <div className={MAIN}>
      <Heading title="My network" action={<Link href="/people" className={btn("plain")}><T>Find people</T></Link>} />
      <NetworkTabs />
      {!list ? (
        <Unavailable />
      ) : list.items.length ? (
        <ul className={`${CARD} divide-y divide-stone-200`}>{list.items.map((p) => <ContactRow key={p.id} person={p} view={view} />)}</ul>
      ) : (
        <Empty title={none}>{me && !me.profile && <Link href="/account/professional" className={btn("plain", "mt-3")}><T>Create profile</T></Link>}</Empty>
      )}
      {list && view === "followers" && <p className="text-sm text-stone-600"><T>Anyone can follow a profile that is open to members. To stop someone seeing what you show your followers, remove them or block them.</T></p>}
      {list && <Pager page={page} pages={Math.ceil(list.shown / 30)} previous={href(page - 1)} next={href(page + 1)} />}
    </div>
  )
}
