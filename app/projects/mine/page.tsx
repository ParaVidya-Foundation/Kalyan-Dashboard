import type { Metadata } from "next"
import Link from "next/link"
import { Joined, Led } from "@/components/connect/projects"
import { Heading, Section, Unavailable } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import type { MyProjects } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "My projects", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function MyProjectsPage() {
  const mine = await tryUser<MyProjects>("connect_projects_mine").catch(() => null)
  const none = <p className="text-sm text-stone-600"><T>None yet</T></p>
  return (
    <div className={MAIN}>
      <Heading title="My projects" action={<div className="flex flex-wrap gap-2"><Link href="/projects" className={btn("plain")}><T>Find projects</T></Link><Link href="/projects/new" className={btn()}><T>New project</T></Link></div>} />
      {!mine ? (
        <Unavailable />
      ) : (
        <>
          <Section title="Projects I lead">{mine.led.length ? <ul className="divide-y divide-stone-200">{mine.led.map((p) => <Led key={p.id} project={p} />)}</ul> : none}</Section>
          <Section title="Projects I take part in">{mine.joined.length ? <ul className="divide-y divide-stone-200">{mine.joined.map((p) => <Joined key={p.id} project={p} />)}</ul> : none}</Section>
        </>
      )}
    </div>
  )
}
