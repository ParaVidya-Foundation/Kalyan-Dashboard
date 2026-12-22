import { notFound } from "next/navigation"
import { PreferenceSettings } from "@/components/settings/preferences"
import { getSessionUser } from "@/lib/server/session"

export default async function PreferencesPage() {
  const user = await getSessionUser()
  if (!user) notFound()
  return <PreferenceSettings prefs={user.preferences} />
}
