import { ProjectDecision } from "@/components/research/desk/connect"
import { Filter } from "@/components/research/desk/filter"
import { Empty, Heading } from "@/components/research/library/kit"
import type { DeskProject } from "@/lib/connect/types"
import { can } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

const VIEWS: [string, string][] = [["submitted", "Waiting"], ["open", "Looking for people"], ["active", "Under way"], ["completed", "Completed"], ["removed", "Taken down"], ["all", "All"]]

export default async function DeskProjectsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const view = VIEWS.find(([k]) => k === show)?.[0] ?? "submitted"
  const [items, me] = await Promise.all([asUser<DeskProject[]>("connect_project_desk", { p_status: view }), getMe()])
  return (
    <>
      <Heading title="Projects">Nothing is listed before someone here approves it.</Heading>
      <Filter path="/admin/research/projects" views={VIEWS} view={view} />
      {items.length ? <ul className="space-y-4">{items.map((x) => <li key={x.id}><ProjectDecision project={x} canPublish={can(me, "research.publish")} canEdit={can(me, "research.edit")} /></li>)}</ul> : <Empty title="No projects here" />}
    </>
  )
}
