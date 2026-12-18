import { CredentialCard } from "@/components/research/desk/connect"
import { Filter } from "@/components/research/desk/filter"
import { Empty, Heading } from "@/components/research/library/kit"
import type { DeskCredential } from "@/lib/connect/types"
import { asUser } from "@/lib/server/research/db"

const VIEWS: [string, string][] = [["pending", "Waiting"], ["verified", "Confirmed"], ["declined", "Not confirmed"], ["revoked", "Withdrawn"], ["all", "All"]]

export default async function DeskVerificationPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const view = VIEWS.find(([k]) => k === show)?.[0] ?? "pending"
  const items = await asUser<DeskCredential[]>("connect_credential_list", { p_status: view })
  return (
    <>
      <Heading title="Checks">Qualifications and affiliations people asked us to confirm. Confirm one only after you have checked it at its source.</Heading>
      <Filter path="/admin/research/verification" views={VIEWS} view={view} />
      {items.length ? <ul className="space-y-4">{items.map((x) => <li key={x.id}><CredentialCard credential={x} /></li>)}</ul> : <Empty title="Nothing here" />}
    </>
  )
}
