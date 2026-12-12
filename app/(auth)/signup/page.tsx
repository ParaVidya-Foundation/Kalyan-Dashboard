import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { SignUpForm } from "@/components/auth/auth-forms"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata: Metadata = { title: "Create account" }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next)
  return (
    <AuthCard
      title="Create your account"
      subtitle="Free. Your tools and charts stay available as a guest too."
      footer={
        <>
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-medium text-amber-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm next={next} />
    </AuthCard>
  )
}
