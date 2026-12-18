import Link from "next/link"
import { Empty, Heading } from "@/components/research/library/kit"
import { ReportCard } from "@/components/research/desk/lists"
import { btn } from "@/components/research/library/styles"
import type { DeskReport } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

const VIEWS = [["open", "Open"], ["copyright", "Copyright"], ["resolved", "Resolved"], ["dismissed", "Dismissed"], ["all", "All"]] as const

export default async function DeskReportsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const view = VIEWS.find(([k]) => k === show)?.[0] ?? "open"
  const reports = await asUser<DeskReport[]>("research_report_list", { p_status: view })
  return (
    <>
      <Heading title="Reports and copyright" />
      <nav aria-label="Show" className="flex flex-wrap gap-2">{VIEWS.map(([k, text]) => <Link key={k} href={`/admin/research/reports?show=${k}`} aria-current={k === view ? "page" : undefined} className={btn(k === view ? "primary" : "plain")}>{text}</Link>)}</nav>
      {reports.length ? <ul className="space-y-4">{reports.map((r) => <li key={r.id}><ReportCard report={r} /></li>)}</ul> : <Empty title="No reports here" />}
    </>
  )
}
