import Image from "next/image"
import Link from "next/link"
import { Award, BookOpen, FolderKanban, LayoutGrid, Link2, MapPin, Newspaper, UserRound } from "lucide-react"
import { BlogGrid } from "@/components/blogs/card"
import { Face, MarkPills } from "@/components/connect/kit"
import { BirthDetails, PersonActions, Skills } from "@/components/connect/profile"
import { ProjectPill } from "@/components/connect/projects"
import { ViewTabs, type ViewTab } from "@/components/connect/view-tabs"
import { When } from "@/components/research/library/kit"
import { ReportButton } from "@/components/research/library/paper-actions"
import { PaperCard } from "@/components/research/library/paper-card"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { blogsHref } from "@/lib/blogs/query"
import type { Card } from "@/lib/blogs/types"
import { personData } from "@/lib/connect/structured"
import { ACHIEVEMENTS, CREDITS, imageHref, KINDS, LANGUAGES, projectHref, SYSTEMS, type Entry, type Named, type Person } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"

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

/** "Nothing here yet", for a section the person hasn't filled or doesn't show. */
const Nothing = ({ text }: { text: string }) => <p className="py-10 text-center text-stone-600"><T>{text}</T></p>
const Papers = ({ items }: { items: Person["publications"] }) => <ul className="grid gap-4 sm:grid-cols-2">{items.map((x) => <li key={x.id}><PaperCard paper={x} /></li>)}</ul>
const Articles = ({ items }: { items: Person["posts"] }) => <ul className="divide-y divide-stone-200">{items.map((x) => <li key={x.slug} className="py-4 first:pt-0"><Link href={`/research/posts/${x.slug}`} className={LINK}>{x.title}</Link><p className="mt-1 text-sm text-stone-700">{x.summary}</p><p className="mt-1 text-xs text-stone-600"><When at={x.publishedAt} /></p></li>)}</ul>

/** The five sections of every profile. Also used on the owner's own page (app/[username]/page.tsx). */
export function personTabs(p: Person, { signedIn, preview, blogs }: { signedIn: boolean; preview?: boolean; blogs?: Card[] | null }): ViewTab[] {
  const written = blogs?.length ? blogs : null
  const topics = p.systems.length > 0 || p.expertise.length > 0 || p.interests.length > 0 || p.languages.length > 0
  const fields = [...p.systems.map((s) => <T key={s}>{SYSTEMS[s]}</T>), ...p.expertise]
  const achievements = p.achievements.filter(({ key }) => ACHIEVEMENTS[key])
  const now = p.experience.filter((e) => !e.to).slice(0, 2)
  const empty = !p.publications.length && !p.posts.length && !written && !fields.length && !now.length && !achievements.length && !p.birth?.chart
  return [
    {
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
          {p.education.length > 0 && <Block title="Education"><Entries items={p.education} /></Block>}
          {p.credentials.length > 0 && <Block title="Checked qualifications"><ul className="space-y-3">{p.credentials.map((c, i) => <li key={i}><p className="font-medium text-stone-900">{c.title}</p><p className="text-sm text-stone-600">{[c.issuer, c.year].filter(Boolean).join(", ")}</p></li>)}</ul></Block>}
          {achievements.length > 0 && <Block title="Achievements"><ul className="space-y-3">{achievements.map(({ key }) => <li key={key} className="flex gap-3"><Award className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden /><div><p className="font-medium text-stone-900"><T>{ACHIEVEMENTS[key].title}</T></p><p className="text-sm text-stone-600"><T>{ACHIEVEMENTS[key].text}</T></p></div></li>)}</ul></Block>}
          {p.coauthors.length > 0 && <Block title="Co-authors"><p className="text-sm leading-relaxed"><Names people={p.coauthors} /></p></Block>}
          {p.birth && <Block title="Birth details"><BirthDetails birth={p.birth} /></Block>}
          <p className="pt-6 text-sm text-stone-600"><T>A green mark means our team has checked it. Everything else on a profile is what the person says about themselves.</T></p>
          {!p.own && !preview && <div className="mt-2"><ReportButton type="researcher" id={p.id} signedIn={signedIn} /></div>}
        </>
      ),
    },
    {
      id: "overview", label: "Overview", icon: <LayoutGrid aria-hidden />, panel: empty ? <Nothing text="Nothing to show yet" /> : (
        <>
          {p.publications.length > 0 && <Block title="Latest research"><Papers items={p.publications.slice(0, 2)} /></Block>}
          {written && <Block title="Latest articles"><BlogGrid items={written.slice(0, 3)} byline={false} /></Block>}
          {!written && p.posts.length > 0 && <Block title="Latest articles"><Articles items={p.posts.slice(0, 2)} /></Block>}
          {fields.length > 0 && <Block title="Expertise"><Chips items={fields.slice(0, 8)} /></Block>}
          {now.length > 0 && <Block title="Current work"><Entries items={now} /></Block>}
          {achievements.length > 0 && <Block title="Achievements"><Chips items={achievements.map(({ key }) => <span key={key} className="inline-flex items-center gap-1.5"><Award className="size-4 text-amber-700" aria-hidden /><T>{ACHIEVEMENTS[key].title}</T></span>)} /></Block>}
          {p.birth?.chart && <Block title="Birth chart"><BirthDetails birth={{ chart: p.birth.chart }} /></Block>}
        </>
      ),
    },
    { id: "research", label: "Research", icon: <BookOpen aria-hidden />, panel: p.publications.length ? <Papers items={p.publications} /> : <Nothing text="No published papers yet" /> },
    { id: "articles", label: "Articles", icon: <Newspaper aria-hidden />, panel: written ? <><Block title="Articles"><BlogGrid items={written} byline={false} />{written.length === 24 && <p className="mt-5 text-sm"><Link href={blogsHref({ author: p.slug })} className={LINK}><T>All articles</T></Link></p>}</Block>{p.posts.length > 0 && <Block title="Research notes"><Articles items={p.posts} /></Block>}</> : p.posts.length ? <Articles items={p.posts} /> : <Nothing text="No published articles yet" /> },
    {
      id: "work", label: "Work", icon: <FolderKanban aria-hidden />, panel: p.experience.length || p.affiliations.length || p.projects.length || p.skills.length ? (
        <>
          {p.experience.length > 0 && <Block title="Experience"><Entries items={p.experience} /></Block>}
          {p.affiliations.length > 0 && <Block title="Affiliations"><ul className="space-y-3">{p.affiliations.map((a, i) => <li key={i}><p className="font-medium text-stone-900">{a.name}</p>{a.role && <p className="text-sm text-stone-600">{a.role}</p>}</li>)}</ul></Block>}
          {p.skills.length > 0 && <Block title="Skills"><Skills person={p} /></Block>}
          {p.projects.length > 0 && <Block title="Projects"><ul className="divide-y divide-stone-200">
            {p.projects.map((x) => (
              <li key={x.slug} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0">
                <div className="min-w-0"><Link href={projectHref(x.slug)} className={LINK}>{x.title}</Link><p className="text-sm text-stone-600">{x.lead ? <T>Project lead</T> : x.credits.map((c, i) => <span key={c}>{i > 0 && ", "}<T>{CREDITS[c]}</T></span>)}</p></div>
                <ProjectPill status={x.status} />
              </li>
            ))}
          </ul></Block>}
        </>
      ) : <Nothing text="No work added yet" />,
    },
  ]
}

/** Somebody's picture across the top of their profile. */
export const Cover = ({ slug, tag }: { slug: string; tag: string }) => <div className="relative aspect-[4/1] max-h-[34dvh] w-full overflow-hidden bg-stone-100 rounded-2xl"><Image src={imageHref(slug, "cover", tag)} alt="" fill unoptimized priority className="object-cover" /></div>

/**
 * A profile, as the database sent it for this viewer. `preview` is the owner looking at their own
 * profile as someone else would (connect_preview): nothing can be done there, and nothing is indexed.
 */
export function PersonView({ p, signedIn, preview, blogs }: { p: Person; signedIn: boolean; preview?: React.ReactNode; blogs?: Card[] | null }) {
  const me = signedIn
  const place = [p.city, p.region, p.country].filter(Boolean).join(", ")
  const facts = [["Papers", p.papers, null], ["Followers", p.followers, "followers"], ["Following", p.followingCount, "following"], ["Readers", p.reads, null]] as const
  const lists = p.lists && !!me && !preview
  const tabs = personTabs(p, { signedIn, preview: !!preview, blogs })
  return (
    <div className="bg-white">
    <div className={`${MAIN} max-w-6xl`}>
      {preview}
      {p.indexed && !preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personData(p)).replace(/</g, "\\u003c") }} />}
      {p.cover && <Cover slug={p.slug} tag={p.cover} />}
      <header className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-5 sm:gap-x-14">
        <div className="sm:row-span-3 sm:px-6"><Face person={p} size="size-20 text-3xl sm:size-36 sm:text-6xl" /></div>
        <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
          <div className="min-w-0"><h1 className="break-words text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">{p.name}</h1><p className="break-all text-sm text-stone-600">@{p.slug}</p></div>
          {p.own ? (
            <Link href="/account/professional" className={btn("plain", "min-h-9 rounded-lg")}><T>Edit profile</T></Link>
          ) : (
            preview ? <button type="button" disabled className={btn("primary", "min-h-9 rounded-lg")}><T>Follow</T></button> : <PersonActions person={p} signedIn={!!me} />
          )}
        </div>
        <ul className="col-span-2 flex justify-around border-y border-stone-200 py-3 text-center text-stone-700 sm:col-span-1 sm:col-start-2 sm:justify-start sm:gap-10 sm:border-0 sm:py-0 sm:text-left">
          {facts.map(([label, n, view]) => n !== null && (
            <li key={label} className="max-sm:flex max-sm:flex-col max-sm:text-sm">
              {view && lists ? <Link href={`${personHref(p.slug)}/network?show=${view}`} className="hover:text-stone-500"><b className="font-semibold tabular-nums text-stone-900">{n}</b> <T>{label}</T></Link> : <><b className="font-semibold tabular-nums text-stone-900">{n}</b> <T>{label}</T></>}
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
          {p.mutual.count > 0 && <p className="text-sm text-stone-600"><T>Followed by</T> <Names people={p.mutual.names} />{p.mutual.count > p.mutual.names.length && <> <T v={{ n: p.mutual.count - p.mutual.names.length }}>{"and {n} more you follow"}</T></>}</p>}
        </div>
      </header>
      <ViewTabs tabs={tabs} label="Profile" />
    </div>
    </div>
  )
}
