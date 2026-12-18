import { notFound } from "next/navigation"
import { CaseFile } from "@/components/research/desk/connect"
import { Heading } from "@/components/research/library/kit"
import type { Case } from "@/lib/connect/types"
import { asUser, ResearchError } from "@/lib/server/research/db"

/** One person, for a decision about their account. The database logs each look. */
export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const person = await asUser<Case>("connect_case", { p_user: id }).catch((e) => {
    if (e instanceof ResearchError && e.status !== 503) notFound()
    throw e
  })
  return (
    <>
      <Heading title={<>{person.name ?? "No name"}</>} />
      <CaseFile person={person} />
    </>
  )
}
