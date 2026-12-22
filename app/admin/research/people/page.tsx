import { Empty, Heading, TextField } from "@/components/research/library/kit"
import Form from "next/form"
import { PersonRow } from "@/components/research/desk/lists"
import { btn } from "@/components/research/library/styles"
import { can, type DeskPerson } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

export default async function DeskPeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q
  const q = typeof query === "string" ? query.slice(0, 100) : ""
  const [people, me] = await Promise.all([asUser<DeskPerson[]>("research_people_admin", { p_q: q }), getMe()])
  return (
    <>
      <Heading title="People">Researchers and staff. Search to find any other account.</Heading>
      <Form action="/admin/research/people" className="flex items-end gap-2"><TextField name="q" type="search" label="Name or e-mail address" defaultValue={q} className="max-w-md flex-1" /><button className={btn("plain")}>Search</button></Form>
      {people.length ? <ul className="space-y-4">{people.map((p) => <li key={p.id}><PersonRow person={p} self={p.id === me?.id} canGrant={can(me, "roles.grant")} /></li>)}</ul> : <Empty title="Nobody found" />}
    </>
  )
}
