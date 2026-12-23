import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthCard } from "@/components/auth/form-parts"
import { ForgotPasswordForm, UpdatePasswordForm } from "@/components/auth/auth-forms"
import { isRecovery, signInMethodsOf } from "@/lib/auth/recent"
import { getSessionUser } from "@/lib/server/session"
import { createSupabaseServerClient } from "@/lib/server/supabase"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function UpdatePasswordPage({ searchParams }: { searchParams: Promise<{ forgot?: string }> }) {
  // The middleware already sends guests to /login; this is the authoritative check.
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/account/update-password")
  if ((await searchParams).forgot) {
    return (
      <AuthCard title="Reset your password" subtitle="Enter your account email and we'll send you a link to choose a new password.">
        <ForgotPasswordForm />
      </AuthCard>
    )
  }
  const { data } = await (await createSupabaseServerClient()).auth.getClaims()
  const askCurrent = signInMethodsOf(data?.claims.app_metadata).includes("email") && !isRecovery(data?.claims.amr)
  return (
    <AuthCard title="Choose a new password" subtitle={user.email ? <><T v={{ name: user.email }}>{"For {name}. You'll stay signed in here; other devices are signed out."}</T></> : undefined}>
      <UpdatePasswordForm askCurrent={askCurrent} />
    </AuthCard>
  )
}
