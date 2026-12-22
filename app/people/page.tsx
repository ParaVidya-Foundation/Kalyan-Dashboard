import type { Metadata } from "next"
import Link from "next/link"
import { PeopleSearch } from "@/components/connect/search"
import { PersonTile } from "@/components/connect/kit"
import { Reason } from "@/components/connect/reason"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
import { PaperCard } from "@/components/research/library/paper-card"
import { Pager } from "@/components/research/library/search"
import { btn, MAIN } from "@/components/research/library/styles"
import { peopleFilters, type Found, type Listed, type PeopleFilters, type Suggestions } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { pageOf } from "@/lib/research/search"
import { getMe, tryUser } from "@/lib/server/research/db"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
export const dynamic = "force-dynamic"
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams
  const filtered = Object.keys(query).length > 0
  const metadata: Metadata = {
    title: "People", description: "Students, astrologers, researchers and teachers of Vedic astrology, with their published work.", alternates: { canonical: "/people" },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  }
  return metadata
}

export default async function PeoplePage({ searchParams }: Props) {
  const query = await searchParams
  const filters = peopleFilters(query)
  const page = pageOf([query.page].flat()[0])
  const start = !Object.keys(filters).length && page === 1
  const me = await getMe()
  const [found, ideas] = await Promise.all([
    tryUser<Found<Listed>>("connect_people", { p: { ...filters, verified: !!filters.verified, page } }),
    start && me ? tryUser<Suggestions>("connect_suggest").catch(() => null) : null,
  ])
  const href = (n: number) => `/people?${new URLSearchParams({ ...(filters as Required<PeopleFilters>), page: String(n) })}`
  return (
    <div className={MAIN}>
      <Heading title="People" action={<Link href="/account/professional" className={btn("plain")}><T>Your profile</T></Link>}><T>Everyone on Kalyan with a public profile. The list is in alphabetical order, with checked profiles first: never by number of followers.</T></Heading>
      <PeopleSearch filters={filters} />
      {!found ? (
        <Unavailable />
      ) : (
        <>
          {!!ideas?.people.length && (
            <section>
              <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>Suggested for you</T></h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ideas.people.map((p) => <li key={p.id}><PersonTile person={p} reason={<Reason why={p.why} />} signedIn /></li>)}</ul>
            </section>
          )}
          <section>
            {start ? !!ideas?.people.length && <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>Everyone</T></h2> : <p role="status" className="mb-4 text-sm text-stone-600">{found.total === 1 ? <T>1 person</T> : <T v={{ n: found.total }}>{"{n} people"}</T>}</p>}
            {found.items.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{found.items.map((p) => <li key={p.id}><PersonTile person={p} signedIn={!!me} /></li>)}</ul> : <Empty title={start ? "No public profiles yet" : "Nobody matches"}><T>People decide themselves whether their profile is shown.</T></Empty>}
            <div className="mt-8"><Pager page={page} pages={Math.ceil(found.total / 24)} previous={href(page - 1)} next={href(page + 1)} /></div>
          </section>
          {!!ideas?.papers.length && (
            <section>
              <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>Papers for you</T></h2>
              <ul className="grid gap-4 md:grid-cols-2">{ideas.papers.map((p) => <li key={p.id}><PaperCard paper={p} /></li>)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
