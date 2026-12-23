import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard, FormMessage } from "@/components/auth/form-parts"
import { ResetPasswordForm } from "@/components/auth/auth-forms"
import { T } from "@/lib/i18n"
import { getSessionUser } from "@/lib/server/session"

// The address holds the link's token: it is told to nobody and kept out of search engines.
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" }
export const dynamic = "force-dynamic"

/** Where the link in the e-mail ends (through /auth/confirm). Opening it changes nothing; sending the form does. */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token, done } = await searchParams
  if (done && (await getSessionUser())) {
    return (
      <AuthCard title="Your password is changed">
        <div className="space-y-5 text-center">
          <FormMessage ok><T>Use your new password from now on. You are signed in here; other devices are signed out.</T></FormMessage>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-md bg-amber-700 px-6 text-sm font-medium text-white hover:bg-amber-800"><T>Continue to Kalyan</T></Link>
        </div>
      </AuthCard>
    )
  }
  return (
    <AuthCard title={token ? "Choose a new password" : "Reset your password"} subtitle={token ? "Your other devices will be signed out." : undefined}
      footer={<Link href="/login" className="font-medium text-amber-700 hover:underline"><T>Back to sign in</T></Link>}>
      <ResetPasswordForm token={typeof token === "string" ? token : ""} />
    </AuthCard>
  )
}
