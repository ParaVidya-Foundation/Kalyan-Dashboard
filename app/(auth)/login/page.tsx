import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { LoginForm } from "@/components/auth/auth-forms"
import { MSG } from "@/lib/auth/messages"
import { safeNextPath } from "@/lib/auth/redirect"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Sign in" }

const ERRORS: Record<string, string> = { link: MSG.linkInvalid, unavailable: MSG.notConfigured }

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
      <LoginForm next={next} initialError={params.error ? ERRORS[params.error] ?? MSG.generic : undefined} />
    </AuthCard>
  )
}
