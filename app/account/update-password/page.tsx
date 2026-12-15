import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthCard } from "@/components/auth/form-parts"
import { UpdatePasswordForm } from "@/components/auth/auth-forms"
import { getSessionUser } from "@/lib/server/session"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function UpdatePasswordPage() {
  // The middleware already sends guests to /login; this is the authoritative check.
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/account/update-password")
  return (
    <AuthCard title="Choose a new password" subtitle={user.email ? <><T v={{ name: user.email }}>{"For {name}. You'll stay signed in here; other devices are signed out."}</T></> : undefined}>
      <UpdatePasswordForm />
    </AuthCard>
  )
}
