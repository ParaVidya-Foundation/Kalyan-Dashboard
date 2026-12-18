import { cache } from "react"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Award, BookOpen, FolderKanban, Link2, MapPin, Newspaper, UserRound } from "lucide-react"
import { Face, MarkPills } from "@/components/connect/kit"
import { BirthDetails, PersonActions, Skills } from "@/components/connect/profile"
import { ProjectPill } from "@/components/connect/projects"
import { ViewTabs, type ViewTab } from "@/components/connect/view-tabs"
import { Unavailable, When } from "@/components/research/library/kit"
import { ReportButton } from "@/components/research/library/paper-actions"
import { PaperCard } from "@/components/research/library/paper-card"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { personData } from "@/lib/connect/structured"
import { ACHIEVEMENTS, AUDIENCES, CREDITS, imageHref, KINDS, LANGUAGES, projectHref, SYSTEMS, type Entry, type Named, type Person } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { isSample } from "@/lib/research/samples"
import { personHref } from "@/lib/research/types"
import { getMe, tryUser } from "@/lib/server/research/db"

type Props = { params: Promise<{ slug: string }> }
export const dynamic = "force-dynamic"
/** The database answers with what this viewer may see, so nothing hidden ever reaches this page. */
const load = cache((slug: string) => (/^[a-z0-9-]{1,120}$/.test(slug) ? tryUser<Person | null>("connect_person", { p_slug: slug }) : null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = await load(slug)
  if (!p) return { title: "Profile", robots: { index: false } }
  return { title: `${p.name}, ${KINDS[p.kind].toLowerCase()}`, description: p.headline ?? `Published work and profile of ${p.name}.`, alternates: { canonical: personHref(slug) }, ...(p.indexed ? {} : { robots: { index: false } }) }
}

const Names = ({ people }: { people: Named[] }) => <>{people.map((p, i) => <span key={p.slug}>{i > 0 && ", "}<Link href={personHref(p.slug)} className={LINK}>{p.name}</Link></span>)}</>
function Entries({ items }: { items: Entry[] }) {
  return (
    <ul className="space-y-4">
      {items.map((e, i) => (
        <li key={i}>
          <p className="font-medium text-stone-900">{e.title}</p>
          {(e.place || e.from || e.to) && <p className="text-sm text-stone-600">{[e.place, [e.from, e.to].filter(Boolean).join("–")].filter(Boolean).join(", ")}</p>}
        </li>
      ))}
    </ul>
  )
}
const Chips = ({ items }: { items: React.ReactNode[] }) => <ul className="flex flex-wrap gap-2">{items.map((x, i) => <li key={i} className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-800">{x}</li>)}</ul>
const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid gap-x-8 gap-y-3 border-b border-stone-200 py-6 first:pt-0 last:border-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
    <h2 className="font-semibold text-stone-900"><T>{title}</T></h2>
    <div className="min-w-0">{children}</div>
  </section>
)
const Sub = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="space-y-2"><h3 className="text-sm font-semibold text-stone-900"><T>{title}</T></h3>{children}</div>

export default async function PersonPage({ params }: Props) {
  const { slug } = await params
  const [p, me] = await Promise.all([load(slug), getMe()])
  if (!p) {
    if (await tryUser("research_facets")) notFound()
    return <div className={MAIN}><Unavailable /></div>
  }
  const place = [p.city, p.country].filter(Boolean).join(", ")
  const facts = [["Papers", p.papers, null], ["Followers", p.followers, "followers"], ["Connections", p.connections, "connections"], ["Readers", p.reads, null]] as const
  const lists = p.connections !== null && !!me
  const sample = isSample(slug)
  const topics = p.systems.length > 0 || p.expertise.length > 0 || p.interests.length > 0 || p.languages.length > 0
  const tabs: ViewTab[] = []
  if (p.publications.length > 0) tabs.push({ id: "papers", label: "Papers", icon: <BookOpen aria-hidden />, panel: <ul className="grid gap-4 sm:grid-cols-2">{p.publications.map((x) => <li key={x.id}><PaperCard paper={x} /></li>)}</ul> })
  tabs.push({
    id: "about", label: "About", icon: <UserRound aria-hidden />, panel: (
      <>
        {topics && (
          <Block title="Expertise"><div className="space-y-5">
                {p.systems.length > 0 && <Sub title="Astrology systems"><Chips items={p.systems.map((s) => <T key={s}>{SYSTEMS[s]}</T>)} /></Sub>}
                {p.expertise.length > 0 && <Sub title="Fields"><Chips items={p.expertise} /></Sub>}
                {p.interests.length > 0 && <Sub title="Research interests"><Chips items={p.interests} /></Sub>}
                {p.languages.length > 0 && <Sub title="Languages"><Chips items={p.languages.map((l) => LANGUAGES[l])} /></Sub>}
              </div></Block>
        )}
        {p.skills.length > 0 && <Block title="Skills"><Skills person={p} /></Block>}
        {p.experience.length > 0 && <Block title="Experience"><Entries items={p.experience} /></Block>}
        {p.education.length > 0 && <Block title="Education"><Entries items={p.education} /></Block>}
        {p.credentials.length > 0 && <Block title="Checked qualifications"><ul className="space-y-3">{p.credentials.map((c, i) => <li key={i}><p className="font-medium text-stone-900">{c.title}</p><p className="text-sm text-stone-600">{[c.issuer, c.year].filter(Boolean).join(", ")}</p></li>)}</ul></Block>}
        {p.affiliations.length > 0 && <Block title="Affiliations"><ul className="space-y-3">{p.affiliations.map((a, i) => <li key={i}><p className="font-medium text-stone-900">{a.name}</p>{a.role && <p className="text-sm text-stone-600">{a.role}</p>}</li>)}</ul></Block>}
        {p.achievements.length > 0 && <Block title="Achievements"><ul className="space-y-3">{p.achievements.map(({ key }) => ACHIEVEMENTS[key] && <li key={key} className="flex gap-3"><Award className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden /><div><p className="font-medium text-stone-900"><T>{ACHIEVEMENTS[key].title}</T></p><p className="text-sm text-stone-600"><T>{ACHIEVEMENTS[key].text}</T></p></div></li>)}</ul></Block>}
        {p.coauthors.length > 0 && <Block title="Co-authors"><p className="text-sm leading-relaxed"><Names people={p.coauthors} /></p></Block>}
        {p.birth && <Block title="Birth details"><BirthDetails birth={p.birth} /></Block>}
        <p className="pt-6 text-sm text-stone-600"><T>A green mark means our team has checked it. Everything else on a profile is what the person says about themselves.</T></p>
        {!p.own && !sample && <div className="mt-2"><ReportButton type="researcher" id={p.id} signedIn={!!me} /></div>}
      </>
    ),
  })
  if (p.projects.length > 0) tabs.push({ id: "projects", label: "Projects", icon: <FolderKanban aria-hidden />, panel: <ul className="divide-y divide-stone-200">
                {p.projects.map((x) => (
                  <li key={x.slug} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0">
                    <div className="min-w-0"><Link href={projectHref(x.slug)} className={LINK}>{x.title}</Link><p className="text-sm text-stone-600">{x.lead ? <T>Project lead</T> : x.credits.map((c, i) => <span key={c}>{i > 0 && ", "}<T>{CREDITS[c]}</T></span>)}</p></div>
                    <ProjectPill status={x.status} />
                  </li>
                ))}
              </ul> })
  if (p.posts.length > 0) tabs.push({ id: "articles", label: "Articles", icon: <Newspaper aria-hidden />, panel: <ul className="divide-y divide-stone-200">{p.posts.map((x) => <li key={x.slug} className="py-4 first:pt-0"><Link href={`/research/posts/${x.slug}`} className={LINK}>{x.title}</Link><p className="mt-1 text-sm text-stone-700">{x.summary}</p><p className="mt-1 text-xs text-stone-600"><When at={x.publishedAt} /></p></li>)}</ul> })
  return (
    <div className="bg-white">
    <div className={`${MAIN} max-w-4xl`}>
      {p.indexed && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personData(p)).replace(/</g, "\\u003c") }} />}
      {p.own && (
        <p className="text-sm text-stone-600">
          {p.restricted ? <T>Your profile is restricted: nobody else can see it.</T> : <><T>Visible to:</T> <b><T>{AUDIENCES[p.audience ?? "private"]}</T></b></>}{" "}
          <Link href={p.restricted ? "/account/appeal" : "/account/professional/privacy"} className={LINK}>{p.restricted ? <T>Read why, or appeal</T> : <T>Change this</T>}</Link>
        </p>
      )}
      {p.cover && <div className="relative aspect-[4/1] overflow-hidden rounded-2xl"><Image src={imageHref(p.slug, "cover", p.cover)} alt="" fill unoptimized priority className="object-cover" /></div>}
      <header className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-5 sm:gap-x-14">
        <div className="sm:row-span-3 sm:px-6"><Face person={p} size="size-20 text-3xl sm:size-36 sm:text-6xl" /></div>
        <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
          <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">{p.name}</h1>
          {p.own ? (
            <Link href="/account/professional" className={btn("plain", "min-h-9 rounded-lg")}><T>Edit profile</T></Link>
          ) : sample ? (
            // An example can't be followed: the buttons only show where they are on a real profile.
            <div className="flex gap-2"><button type="button" disabled className={btn("primary", "min-h-9 rounded-lg")}><T>Follow</T></button><button type="button" disabled className={btn("plain", "min-h-9 rounded-lg")}><T>Connect</T></button></div>
          ) : (
            <PersonActions person={p} signedIn={!!me} />
          )}
        </div>
        <ul className="col-span-2 flex justify-around border-y border-stone-200 py-3 text-center text-stone-700 sm:col-span-1 sm:col-start-2 sm:justify-start sm:gap-10 sm:border-0 sm:py-0 sm:text-left">
          {facts.map(([label, n, view]) => (n !== null || sample) && (
            <li key={label} className="max-sm:flex max-sm:flex-col max-sm:text-sm">
              {view && lists ? <Link href={`${personHref(p.slug)}/network?show=${view}`} className="hover:text-stone-500"><b className="font-semibold tabular-nums text-stone-900">{n}</b> <T>{label}</T></Link> : <><b className="font-semibold tabular-nums text-stone-900">{n ?? "–"}</b> <T>{label}</T></>}
            </li>
          ))}
        </ul>
        <div className="col-span-2 min-w-0 space-y-2 leading-relaxed text-stone-800 sm:col-span-1 sm:col-start-2">
          <p className="font-semibold text-stone-900">{p.headline ?? <T>{KINDS[p.kind]}</T>}</p>
          <p className="text-stone-600">{p.headline && <T>{KINDS[p.kind]}</T>}{p.headline && p.affiliation && ", "}{p.affiliation}</p>
          {p.biography && <p className="max-w-prose whitespace-pre-line break-words">{p.biography}</p>}
          {place && <p className="flex items-center gap-1.5 text-sm text-stone-600"><MapPin className="size-4 shrink-0" aria-hidden />{place}</p>}
          {(p.orcid || p.links.length > 0) && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <Link2 className="size-4 shrink-0 text-stone-600" aria-hidden />
              {p.links.map((l) => <a key={l.url} href={l.url} rel="nofollow ugc noopener" className={`${LINK} break-words`}>{l.label}</a>)}
              {p.orcid && <a href={`https://orcid.org/${p.orcid}`} rel="noopener" className={LINK}>ORCID</a>}
            </p>
          )}
          <div className="flex flex-wrap gap-2"><MarkPills marks={p.marks} email /></div>
          {p.mutual.length > 0 && <p className="text-sm text-stone-600"><T>Mutual connections:</T> <Names people={p.mutual.slice(0, 3)} />{p.mutual.length > 3 && ` +${p.mutual.length - 3}`}</p>}
        </div>
      </header>
      <ViewTabs tabs={tabs} label="Profile" />
    </div>
    </div>
  )
}
