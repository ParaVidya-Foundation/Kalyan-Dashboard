import { JoinForm, ProfileForm } from "@/components/connect/editor"
import { loadMe } from "@/lib/server/connect/me"
import { getSessionUser } from "@/lib/server/session"

export default async function ProfessionalPage() {
  const me = await loadMe()
  if (!me) return null
  return me.profile ? <ProfileForm me={me} profile={me.profile} /> : <JoinForm name={(await getSessionUser())?.name ?? ""} />
}
