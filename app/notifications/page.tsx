import type { Metadata } from "next"
import Link from "next/link"
import { Clock, Settings2 } from "lucide-react"
import { Areas, MarkAll, NoteList } from "@/components/connect/notifications"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
import { btn, CARD, MAIN } from "@/components/research/library/styles"
import type { Notes } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { AREAS, type Area } from "@/lib/notices/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string; area?: string }> }) {
  const { show, before, area: asked } = await searchParams
  const unread = show === "unread"
  const area = asked && Object.hasOwn(AREAS, asked) ? (asked as Area) : null
  const notes = await tryUser<Notes>("connect_notifications", { p_before: before && /^\d{1,15}$/.test(before) ? Number(before) : null, p_unread: unread, ...(area && { p_area: area }) }).catch(() => null)
  const last = notes?.items.at(-1)
  return (
    <div className={MAIN}>
      <Heading
        title="Notifications"
        action={
          <div className="flex flex-wrap gap-2">
            {!!notes?.unread && <MarkAll />}
            <Link href="/notifications/reminders" className={btn("plain")}><Clock aria-hidden /><T>Reminders</T></Link>
            <Link href="/settings/notifications" className={btn("plain")}><Settings2 aria-hidden /><T>Settings</T></Link>
          </div>
        }
      />
      {!notes ? (
        <Unavailable />
      ) : (
        <div className="min-w-0 space-y-4">
          <Areas area={area} unread={unread} />
          {notes.items.length ? <div className={`${CARD} overflow-hidden`}><NoteList items={notes.items} /></div> : <Empty title="You're up to date" />}
          {notes.items.length === 30 && last && <Link href={`/notifications?${unread ? "show=unread&" : ""}${area ? `area=${area}&` : ""}before=${last.id}`} className={btn("plain")}><T>Older</T></Link>}
        </div>
      )}
    </div>
  )
}
