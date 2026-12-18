import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ProjectForm } from "@/components/connect/projects"
import { Heading } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import type { Project } from "@/lib/connect/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Edit project", robots: { index: false } }
export const dynamic = "force-dynamic"

export default async function EditProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await tryUser<Project | null>("connect_project", { p_slug: (await params).slug.slice(0, 110) })
  if (!p?.own || !["draft", "rejected", "open"].includes(p.status)) notFound()
  return <div className={MAIN}><Heading title="Edit project" /><ProjectForm project={p} /></div>
}
