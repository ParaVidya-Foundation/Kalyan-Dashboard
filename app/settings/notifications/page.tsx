import { NotificationSettings } from "@/components/settings/notifications"
import type { Notes } from "@/lib/connect/types"
import { getNoticeCentre } from "@/lib/server/notices"
import { tryUser } from "@/lib/server/research/db"

export default async function NotificationSettingsPage() {
  const [notes, centre] = await Promise.all([tryUser<Notes>("connect_notifications", { p_before: null, p_unread: false }).catch(() => null), getNoticeCentre()])
  return <NotificationSettings muted={notes?.muted ?? null} centre={centre} />
}
