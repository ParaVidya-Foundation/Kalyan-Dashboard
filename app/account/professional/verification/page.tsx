import { redirect } from "next/navigation"
import { Verification } from "@/components/connect/verification"
import { loadMe } from "@/lib/server/connect/me"

export default async function VerificationPage() {
  const me = await loadMe()
  if (!me) return null
  if (!me.profile) redirect("/account/professional")
  return <Verification me={me} />
}
