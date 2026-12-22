import { notFound } from "next/navigation"
import { DataSettings } from "@/components/settings/data"
import { getAccount } from "@/lib/server/account"
import { listReports } from "@/lib/server/numerology"
import { loadSignIn } from "@/lib/server/settings"

export default async function DataPage() {
  const [account, reports, signIn] = await Promise.all([getAccount(), listReports().catch(() => null), loadSignIn()])
  if (!account || !signIn) notFound()
  return <DataSettings account={account} reports={reports} hasPassword={signIn.hasPassword} providers={signIn.connected.map((c) => c.provider)} />
}
