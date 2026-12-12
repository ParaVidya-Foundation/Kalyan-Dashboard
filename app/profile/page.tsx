import type { Metadata } from "next"
import { ProfileDashboard } from "@/components/users/profile-dashboard"
import { getAccount } from "@/lib/server/account"

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  const account = await getAccount()
  return <ProfileDashboard key={account?.id ?? "guest"} account={account} />
}
