import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { LoginForm } from "@/components/auth/auth-forms"
import { MSG } from "@/lib/auth/messages"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata: Metadata = { title: "Sign in" }

const ERRORS: Record<string, string> = { link: MSG.linkInvalid, unavailable: MSG.notConfigured }

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const next = safeNextPath(searchParams.next)
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to keep your charts and settings across devices."
      footer={
        <>
          New to Kalyan?{" "}
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-medium text-amber-700 hover:underline">
            Create an account
          </Link>
          <p className="mt-2 text-xs text-gray-500">All tools keep working without an account.</p>
        </>
      }
    >
      <LoginForm next={next} initialError={searchParams.error ? ERRORS[searchParams.error] ?? MSG.generic : undefined} />
    </AuthCard>
  )
}
