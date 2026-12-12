import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { SignUpForm } from "@/components/auth/auth-forms"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata: Metadata = { title: "Create account" }

export default function SignUpPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = safeNextPath(searchParams.next)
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
