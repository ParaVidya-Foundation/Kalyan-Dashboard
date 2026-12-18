import { AppealCard } from "@/components/research/desk/connect"
import { Filter } from "@/components/research/desk/filter"
import { Empty, Heading } from "@/components/research/library/kit"
import type { DeskAppeal } from "@/lib/connect/types"
import { asUser } from "@/lib/server/research/db"

const VIEWS: [string, string][] = [["open", "Open"], ["granted", "Accepted"], ["refused", "Turned down"], ["all", "All"]]

export default async function DeskAppealsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const view = VIEWS.find(([k]) => k === show)?.[0] ?? "open"
  const items = await asUser<DeskAppeal[]>("connect_appeal_list", { p_status: view })
  return (
    <>
      <Heading title="Appeals">An appeal is decided by someone other than the person who took the decision.</Heading>
      <Filter path="/admin/research/appeals" views={VIEWS} view={view} />
      {items.length ? <ul className="space-y-4">{items.map((x) => <li key={x.id}><AppealCard appeal={x} /></li>)}</ul> : <Empty title="No appeals here" />}
    </>
  )
}
