import { redirect } from "next/navigation"
import { BirthForm, PrivacyForm } from "@/components/connect/editor"
import { loadMe } from "@/lib/server/connect/me"

export default async function ProfilePrivacyPage() {
  const me = await loadMe()
  if (!me) return null
  if (!me.profile) redirect("/account/professional")
  return <><PrivacyForm profile={me.profile} /><BirthForm me={me} audience={me.profile.audience} /></>
}
