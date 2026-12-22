import { Unavailable } from "@/components/research/library/kit"
import { PrivacySettings } from "@/components/settings/privacy"
import { loadMe } from "@/lib/server/connect/me"

export default async function PrivacyPage() {
  const me = await loadMe()
  return me ? <PrivacySettings me={me} profile={me.profile} /> : <Unavailable />
}
