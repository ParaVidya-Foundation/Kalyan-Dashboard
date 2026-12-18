import type { Metadata } from "next"
import { ProfileDashboard } from "@/components/users/profile-dashboard"
import { getAccount } from "@/lib/server/account"
import type { Person } from "@/lib/connect/types"
import { loadMe } from "@/lib/server/connect/me"
import { asUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  const [account, me] = await Promise.all([getAccount(), loadMe().catch(() => null)])
  const count = (view: string) => asUser<{ total: number }>("connect_network", { p_view: view, p_page: 1 }).then((r) => r.total).catch(() => null)
  const slug = account && me?.profile?.slug
  const [followers, following, person] = account
    ? await Promise.all([count("followers"), count("following"), slug ? asUser<Person | null>("connect_person", { p_slug: slug }).catch(() => null) : null])
    : [null, null, null]

  return (
    <ProfileDashboard
      key={account?.id ?? "guest"}
      account={account}
      socialCounts={{ followers, following }}
      person={person}
    />
  )
}
