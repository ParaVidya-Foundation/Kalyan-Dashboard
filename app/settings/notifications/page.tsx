import { NotificationSettings } from "@/components/settings/notifications"
import type { Notes } from "@/lib/connect/types"
import { tryUser } from "@/lib/server/research/db"

export default async function NotificationSettingsPage() {
  const notes = await tryUser<Notes>("connect_notifications", { p_before: null, p_unread: false }).catch(() => null)
  return <NotificationSettings muted={notes?.muted ?? null} />
}
