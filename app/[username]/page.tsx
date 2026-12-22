import { cache } from "react"
import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { PersonView } from "@/components/connect/person-view"
import { Unavailable } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import { OwnProfile } from "@/app/profile/own-profile"
import { KINDS, type Moved, type Person } from "@/lib/connect/types"
import { personHref } from "@/lib/research/types"
import { articlesBy } from "@/lib/server/blog/read"
import { getMe, tryUser } from "@/lib/server/research/db"
import { getSessionUser } from "@/lib/server/session"
import { USERNAME } from "@/lib/usernames"

type Props = { params: Promise<{ username: string }> }
export const dynamic = "force-dynamic"

/** Any address at the first level that isn't a page. Next.js looks for a page first, so none is ever hidden by a username. */
const load = cache(async (name: string) => {
  if (name !== name.toLowerCase() && USERNAME.test(name.toLowerCase())) permanentRedirect(personHref(name.toLowerCase()))
  if (name.length > 120 || !USERNAME.test(name)) notFound()
  // The database answers with what this viewer may see, so nothing hidden ever reaches this page.
  const [p, user] = await Promise.all([tryUser<Person | Moved | null>("connect_person", { p_slug: name }), getSessionUser()])
  // An old username leads to the profile's address now.
  if (p && "moved" in p) permanentRedirect(personHref(p.moved))
  const own = user?.status === "active" && user.username === name
  // Private profiles and names nobody has look the same from outside.
  if (!p && !own && (await tryUser("research_facets"))) notFound()
  return { p, own }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params
  const { p } = await load(username)
  if (!p) return { title: "Profile", robots: { index: false } }
  return {
    title: `${p.name} (@${p.slug})`, description: p.headline ?? `${KINDS[p.kind]}. Published work and profile of ${p.name}.`, alternates: { canonical: personHref(p.slug) },
    openGraph: { type: "profile", title: p.name, description: p.headline ?? KINDS[p.kind], url: personHref(p.slug), username: p.slug },
    ...(p.indexed ? {} : { robots: { index: false } }),
  }
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params
  const { p, own } = await load(username)
  if (own) return <OwnProfile person={p} />
  if (!p) return <div className={MAIN}><Unavailable /></div>
  const [me, blogs] = await Promise.all([getMe(), articlesBy(p.slug)])
  return <PersonView p={p} signedIn={!!me} blogs={blogs} />
}
