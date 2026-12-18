import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthCard } from "@/components/auth/form-parts"
import { TwoStep } from "@/components/auth/two-step"
import { safeNextPath } from "@/lib/auth/redirect"
import { getSessionUser } from "@/lib/server/session"
import { createRequestAuthClient } from "@/lib/server/supabase"

export const metadata: Metadata = { title: "Two-step sign-in", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/account/security")
  const next = safeNextPath((await searchParams).next, "")
  const auth = await createRequestAuthClient()
  const [{ data: factors }, { data: level }] = await Promise.all([auth.mfa.listFactors(), auth.mfa.getAuthenticatorAssuranceLevel()])
  return (
    <AuthCard title="Two-step sign-in" subtitle="A code from an app on your phone, on top of your password. The editorial desk needs it.">
      <TwoStep factors={(factors?.totp ?? []).map((f) => ({ id: f.id, createdAt: f.created_at }))} confirmed={level?.currentLevel === "aal2"} next={next} />
    </AuthCard>
  )
}
