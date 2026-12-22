import { personTabs } from "@/components/connect/person-view"
import { ProfileDashboard } from "@/components/users/profile-dashboard-lazy"
import type { Person } from "@/lib/connect/types"
import { getAccount } from "@/lib/server/account"
import { articlesBy } from "@/lib/server/blog/read"
import { asUser } from "@/lib/server/research/db"

/** Your own profile, with what only you can see. `person` is the public side, if there is one yet. */
export async function OwnProfile({ person }: { person: Person | null }) {
  const count = (view: string) => asUser<{ total: number }>("connect_network", { p_view: view, p_page: 1 }).then((r) => r.total).catch(() => null)
  const account = await getAccount()
  const blogs = person && account ? await articlesBy(person.slug, account.id) : null
  const [followers, following] = person ? [person.followers, person.followingCount] : account ? await Promise.all([count("followers"), count("following")]) : [null, null]
  return <ProfileDashboard key={account?.id ?? "guest"} account={account} socialCounts={{ followers, following }} person={person} sections={person ? personTabs(person, { signedIn: true, blogs }).filter((t) => t.id !== "about") : []} />
}
