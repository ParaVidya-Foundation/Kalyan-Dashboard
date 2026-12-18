import type { Metadata } from "next"
import Link from "next/link"
import { ProjectCard } from "@/components/connect/projects"
import { ProjectSearch } from "@/components/connect/project-search"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, MAIN } from "@/components/research/library/styles"
import { PROJECT_STATUS, SYSTEMS, type Found, type ProjectCard as Card } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { pageOf } from "@/lib/research/search"
import { tryUser } from "@/lib/server/research/db"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
export const dynamic = "force-dynamic"
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const metadata: Metadata = { title: "Projects", description: "Vedic astrology research projects looking for contributors.", alternates: { canonical: "/projects" }, ...(Object.keys(await searchParams).length ? { robots: { index: false, follow: true } } : {}) }
  return metadata
}

export default async function ProjectsPage({ searchParams }: Props) {
  const query = await searchParams
  const one = (k: string) => [query[k]].flat()[0]?.trim().slice(0, 100) || undefined
  const status = one("status"), system = one("system"), page = pageOf(one("page"))
  const filters = { q: one("q"), status: status && Object.hasOwn(PROJECT_STATUS, status) ? status : undefined, system: system && Object.hasOwn(SYSTEMS, system) ? system : undefined }
  const found = await tryUser<Found<Card>>("connect_projects", { p: { ...filters, page } })
  const href = (n: number) => `/projects?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>), page: String(n) })}`
  return (
    <div className={MAIN}>
      <Heading title="Projects" action={<div className="flex flex-wrap gap-2"><Link href="/projects/mine" className={btn("plain")}><T>My projects</T></Link><Link href="/projects/new" className={btn()}><T>New project</T></Link></div>}><T>Research that needs more people. Our team checks every project before it is listed.</T></Heading>
      <ProjectSearch filters={filters} />
      {!found ? <Unavailable /> : found.items.length ? <ul className="grid gap-4 md:grid-cols-2">{found.items.map((p) => <li key={p.id}><ProjectCard project={p} /></li>)}</ul> : <Empty title="No projects here yet" />}
      {found && <Pager page={page} pages={Math.ceil(found.total / 20)} previous={href(page - 1)} next={href(page + 1)} />}
    </div>
  )
}
