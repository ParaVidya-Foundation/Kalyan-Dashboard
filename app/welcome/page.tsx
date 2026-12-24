import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Onboarding } from "@/components/onboarding/onboarding"
import { safeNextPath } from "@/lib/auth/redirect"
import { getAccount } from "@/lib/server/account"
import { getNoticeCentre } from "@/lib/server/notices"

export const metadata: Metadata = { title: "Welcome", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/dashboard")
  const account = await getAccount()
  if (!account) redirect(`/login?next=${encodeURIComponent("/welcome")}`)
  // Private details can't be read right now: don't hold the person here.
  if (!account.details) redirect(next)
  const home = (await getNoticeCentre().catch(() => null))?.settings.place ?? null
  return <Onboarding key={account.id} account={account} details={account.details} home={home} next={next} />
}
