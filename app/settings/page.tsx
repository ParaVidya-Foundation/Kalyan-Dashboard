import type { Metadata } from "next"
import SettingsClient from "@/components/settings/SettingsClient"
import { getAccount } from "@/lib/server/account"

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function SettingsPage() {
  const account = await getAccount()
  return (
    <div className="font-profile-ui">
      <SettingsClient key={account?.id ?? "guest"} account={account} />
    </div>
  )
}
