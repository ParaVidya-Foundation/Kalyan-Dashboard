import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { SignUpForm } from "@/components/auth/auth-forms"
import { OAuthButtons } from "@/components/auth/oauth-buttons"
import { oauthMessage } from "@/lib/auth/messages"
import { safeNextPath } from "@/lib/auth/redirect"
import { enabledProviders } from "@/lib/server/oauth"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Create account" }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  return (
    <AuthCard
      title="Create your account"
      subtitle="Free. Generate Kundlis and keep them across your devices."
      footer={
        <>
          <T>{"Already have an account?"}</T>{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-medium text-amber-700 hover:underline">
            <T>{"Sign in"}</T>
          </Link>
        </>
      }
    >
      <OAuthButtons next={next} providers={await enabledProviders()} from="signup" error={params.error ? oauthMessage(String(params.error)) : undefined} />
      <SignUpForm next={next} />
    </AuthCard>
  )
}
