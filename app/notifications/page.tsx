import type { Metadata } from "next"
import Link from "next/link"
import { MarkAll, NoteList, TopicSettings } from "@/components/connect/notifications"
import { Empty, Heading, Section, Unavailable } from "@/components/research/library/kit"
import { btn, CARD, MAIN } from "@/components/research/library/styles"
import type { Notes } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string }> }) {
  const { show, before } = await searchParams
  const unread = show === "unread"
  const notes = await tryUser<Notes>("connect_notifications", { p_before: before && /^\d{1,15}$/.test(before) ? Number(before) : null, p_unread: unread }).catch(() => null)
  const last = notes?.items.at(-1)
  return (
    <div className={MAIN}>
      <Heading title="Notifications" action={!!notes?.unread && <MarkAll />} />
      {!notes ? (
        <Unavailable />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <nav className="flex gap-2">
              <Link href="/notifications" aria-current={unread ? undefined : "page"} className={btn(unread ? "plain" : "primary")}><T>All</T></Link>
              <Link href="/notifications?show=unread" aria-current={unread ? "page" : undefined} className={btn(unread ? "primary" : "plain")}><T>Unread</T>{notes.unread > 0 && ` (${notes.unread})`}</Link>
            </nav>
            {notes.items.length ? <div className={`${CARD} overflow-hidden`}><NoteList items={notes.items} /></div> : <Empty title="You're up to date" />}
            {notes.items.length === 30 && last && <Link href={`/notifications?${unread ? "show=unread&" : ""}before=${last.id}`} className={btn("plain")}><T>Older</T></Link>}
          </div>
          <Section title="Tell me about"><TopicSettings muted={notes.muted} /></Section>
        </div>
      )}
    </div>
  )
}
