import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { LoginForm } from "@/components/auth/auth-forms"
import { OAuthButtons } from "@/components/auth/oauth-buttons"
import { oauthMessage } from "@/lib/auth/messages"
import { safeNextPath } from "@/lib/auth/redirect"
import { enabledProviders } from "@/lib/server/oauth"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Sign in" }

type Props = { searchParams: Promise<{ next?: string; error?: string }> }

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to keep your charts and settings across devices."
      footer={
        <>
          <T>{"New to Kalyan?"}</T>{" "}
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-medium text-amber-700 hover:underline">
            <T>{"Create an account"}</T>
          </Link>
        </>
      }
    >
      <OAuthButtons next={next} providers={await enabledProviders()} />
      <LoginForm next={next} initialError={params.error ? oauthMessage(String(params.error)) : undefined} />
    </AuthCard>
  )
}
