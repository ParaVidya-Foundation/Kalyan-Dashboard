import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ProjectForm } from "@/components/connect/projects"
import { Heading } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import { loadMe } from "@/lib/server/connect/me"

export const metadata: Metadata = { title: "New project", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NewProjectPage() {
  if (!(await loadMe())?.profile) redirect("/account/professional")
  return <div className={MAIN}><Heading title="New project" /><ProjectForm project={null} /></div>
}
