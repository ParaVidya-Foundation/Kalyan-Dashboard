import { cache } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Join, Lead, Manage, ProjectPill } from "@/components/connect/projects"
import { Section, Unavailable } from "@/components/research/library/kit"
import { ReportButton } from "@/components/research/library/paper-actions"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { CREDITS, projectHref, SYSTEMS, type Network, type Project } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { getMe, tryUser } from "@/lib/server/research/db"

type Props = { params: Promise<{ slug: string }> }
export const dynamic = "force-dynamic"
const load = cache((slug: string) => (/^[a-z0-9-]{1,110}$/.test(slug) ? tryUser<Project | null>("connect_project", { p_slug: slug }) : null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = await load(slug)
  return p ? { title: p.title, description: p.summary.slice(0, 160), alternates: { canonical: projectHref(slug) }, ...(p.approved ? {} : { robots: { index: false } }) } : { title: "Project", robots: { index: false } }
}

const H3 = ({ children }: { children: string }) => <h3 className="mt-6 text-sm font-semibold text-stone-900"><T>{children}</T></h3>
export default async function ProjectPage({ params }: Props) {
  const { slug } = await params
  const [p, me] = await Promise.all([load(slug), getMe()])
  if (!p) {
    if (await tryUser("research_facets")) notFound()
    return <div className={MAIN}><Unavailable /></div>
  }
  const peers = p.own && (p.status === "open" || p.status === "active") ? await tryUser<Network>("connect_network", { p_view: "connections", p_page: 1 }) : null
  return (
    <div className={MAIN}>
      <header className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-3"><ProjectPill status={p.status} />{p.own && ["draft", "rejected", "open"].includes(p.status) && <Link href={`${projectHref(slug)}/edit`} className={`${LINK} text-sm`}><T>Edit</T></Link>}</div>
        <h1 className="mt-3 break-words font-playfair text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">{p.title}</h1>
        <p className="mt-2 text-stone-700"><T>Project lead</T>: <Lead lead={p.lead} /></p>
        {p.staffNote && <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{p.staffNote}</p>}
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Section title="About">
            <p className="max-w-prose whitespace-pre-line break-words leading-relaxed text-stone-800">{p.summary}</p>
            {p.objectives.length > 0 && <><H3>Objectives</H3><ul className="mt-2 list-disc space-y-1.5 pl-5 text-stone-800">{p.objectives.map((o) => <li key={o}>{o}</li>)}</ul></>}
            {p.roles.length > 0 && <><H3>Roles</H3><dl className="mt-2 space-y-2">{p.roles.map((r, i) => <div key={i}><dt className="font-medium text-stone-900">{r.name}</dt>{r.about && <dd className="text-sm text-stone-700">{r.about}</dd>}</div>)}</dl></>}
            {(p.expertise.length > 0 || p.systems.length > 0) && <><H3>Expertise needed</H3><p className="mt-2 text-sm text-stone-800">{[...p.systems.map((s) => <T key={s}>{SYSTEMS[s]}</T>), ...p.expertise].map((x, i) => <span key={i}>{i > 0 && ", "}{x}</span>)}</p></>}
          </Section>
          {p.people.length > 0 && (
            <Section title="Contributors">
              <ul className="divide-y divide-stone-200">{p.people.map((x) => <li key={x.slug} className="py-3 first:pt-0"><Link href={personHref(x.slug)} className={LINK}>{x.name}</Link><p className="text-sm text-stone-600">{x.credits.length ? x.credits.map((c, i) => <span key={c}>{i > 0 && ", "}<T>{CREDITS[c]}</T></span>) : x.role}</p></li>)}</ul>
            </Section>
          )}
          {p.own && <Manage project={p} connections={peers?.items ?? []} />}
        </div>
        <aside className="space-y-6">
          <Join project={p} signedIn={!!me} />
          {p.own && <Link href="/projects/mine" className={btn("plain")}><T>My projects</T></Link>}
          {!p.own && p.approved && <ReportButton type="project" id={p.id} signedIn={!!me} />}
        </aside>
      </div>
    </div>
  )
}
