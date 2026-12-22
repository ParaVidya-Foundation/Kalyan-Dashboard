import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { OwnProfile } from "@/app/profile/own-profile"
import type { Person } from "@/lib/connect/types"
import { personHref } from "@/lib/research/types"
import { loadMe } from "@/lib/server/connect/me"
import { asUser } from "@/lib/server/research/db"
import { getSessionUser } from "@/lib/server/session"

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The old address of your own profile: it leads to /username. Guests are asked to sign in here. */
export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [user, { tab }] = await Promise.all([getSessionUser(), searchParams])
  if (user?.status === "active" && user.username) redirect(`${personHref(user.username)}${typeof tab === "string" ? `?tab=${encodeURIComponent(tab)}` : ""}`)
  // The database has no usernames yet (migration 20261222100000): show the profile here, as before.
  const slug = user && (await loadMe().catch(() => null))?.profile?.slug
  return <OwnProfile person={slug ? await asUser<Person | null>("connect_person", { p_slug: slug }).catch(() => null) : null} />
}
