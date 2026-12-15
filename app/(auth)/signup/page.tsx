import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { SignUpForm } from "@/components/auth/auth-forms"
import { safeNextPath } from "@/lib/auth/redirect"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Create account" }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next)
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
      <SignUpForm next={next} />
    </AuthCard>
  )
}
