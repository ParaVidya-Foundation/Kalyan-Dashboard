import { ReportRow } from "@/components/blogs/desk/forms"
import { Filter } from "@/components/research/desk/filter"
import { Empty, Heading } from "@/components/research/library/kit"
import type { DeskReport } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

export default async function BlogReportsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const view = (await searchParams).show === "done" ? "done" : "open"
  const reports = await asUser<DeskReport[]>("blog_report_list", { p_status: view })
  return (
    <>
      <Heading title="Reports" />
      <Filter path="/admin/blogs/reports" view={view} views={[["open", "Open"], ["done", "Closed"]]} />
      {reports.length ? <ul className="space-y-4">{reports.map((r) => <ReportRow key={r.id} report={r} />)}</ul> : <Empty title="No reports" />}
    </>
  )
}
