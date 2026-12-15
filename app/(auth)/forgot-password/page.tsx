import type { Metadata } from "next"
import Link from "next/link"
import { AuthCard } from "@/components/auth/form-parts"
import { ForgotPasswordForm } from "@/components/auth/auth-forms"
import { T } from "@/lib/i18n"

export const metadata: Metadata = { title: "Reset password" }

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a link to choose a new password."
      footer={
        <Link href="/login" className="font-medium text-amber-700 hover:underline">
          <T>Back to sign in</T>
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  )
}
