import { notFound } from "next/navigation"
import { SecuritySettings } from "@/components/settings/security"
import { getSessionUser } from "@/lib/server/session"
import { loadSessions, loadSignIn } from "@/lib/server/settings"

export default async function SecurityPage() {
  const [user, signIn, sessions] = await Promise.all([getSessionUser(), loadSignIn(), loadSessions()])
  if (!user || !signIn) notFound()
  return <SecuritySettings hasPassword={signIn.hasPassword} twoStep={signIn.twoStep} sessions={sessions} timezone={user.preferences.timezone} />
}
