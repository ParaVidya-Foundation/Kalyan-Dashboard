import { JoinForm, ProfileForm, Username } from "@/components/connect/editor"
import { loadMe } from "@/lib/server/connect/me"
import { getSessionUser } from "@/lib/server/session"

export default async function ProfessionalPage() {
  const me = await loadMe()
  if (!me) return null
  if (me.profile) return <ProfileForm me={me} profile={me.profile} />
  const user = await getSessionUser()
  return <div className="space-y-6"><JoinForm name={user?.name ?? ""} />{user?.username && <Username slug={user.username} name={user.name ?? ""} />}</div>
}
