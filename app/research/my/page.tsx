import Link from "next/link"
import { Plus } from "lucide-react"
import { Empty, Heading, Pill, Section, StatusPill, When } from "@/components/research/library/kit"
import { btn, LINK } from "@/components/research/library/styles"
import { ConsentCard, JoinForm, Notifications } from "@/components/research/my/overview"
import { can, type Mine, type Notification } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

export default async function MyResearchPage() {
  const me = await getMe()
  if (!me) return null
  const author = can(me, "research.submit")
  const [mine, news] = await Promise.all([asUser<Mine>("research_mine"), asUser<Notification[]>("research_notification_list", { p_mark: false })])
  return (
    <>
      <Heading title="My research" action={me.profile && author && !me.profile.restricted && <Link href="/research/my/submissions/new" className={btn()}><Plus aria-hidden />New paper</Link>} />
      {me.profile?.restricted && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950">An administrator has stopped this account from submitting. <Link href="/account/appeal" className="font-semibold underline">Read why, or appeal</Link></p>}
      {mine.consents.length > 0 && (
        <Section title="Papers that name you as an author">
          <ul className="space-y-4">{mine.consents.map((c) => <li key={c.id}><ConsentCard consent={c} /></li>)}</ul>
        </Section>
      )}
      {mine.reviews.length > 0 && (
        <Section title="Reviews you were asked for">
          <ul className="divide-y divide-stone-200">
            {mine.reviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/research/my/reviews/${r.id}`} className={LINK}>{r.title}</Link>{r.dueOn && <p className="text-sm text-stone-600">Due <When at={r.dueOn} /></p>}</div>
                <Pill>{r.status === "invited" ? "Waiting for your answer" : r.status === "accepted" ? "To do" : "Sent"}</Pill>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {/* A professional profile alone doesn't make someone an author: that takes the editorial terms. */}
      {!me.profile || (!author && !me.profile.restricted) ? (
        <JoinForm name={me.profile?.name} />
      ) : (
        <>
          <Section title="Papers">
            {mine.papers.length ? (
              <ul className="divide-y divide-stone-200">
                {mine.papers.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/research/my/submissions/${p.id}`} className={LINK}>{p.title}</Link>
                      <p className="text-sm text-stone-600">Changed <When at={p.updatedAt} />{p.status === "published" && `, ${p.reads} ${p.reads === 1 ? "reader" : "readers"}`}{!p.owner && ", co-author"}</p>
                    </div>
                    <StatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No papers yet">Start a draft. Only you see it until you submit it.</Empty>
            )}
          </Section>
          <Section title="Articles" action={!me.profile.restricted && <Link href="/research/my/posts/new" className={btn("plain")}><Plus aria-hidden />New article</Link>}>
            {mine.posts.length ? (
              <ul className="divide-y divide-stone-200">
                {mine.posts.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div><Link href={p.status === "published" ? `/research/posts/${p.slug}` : `/research/my/posts/${p.id}`} className={LINK}>{p.title}</Link>{p.staffNote && <p className="text-sm text-stone-700">Editors: {p.staffNote}</p>}</div>
                    <StatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-600">Shorter pieces for your profile. An editor checks them before they appear.</p>
            )}
          </Section>
        </>
      )}
      <Section title="Notifications"><Notifications items={news} unread={me.unread} /></Section>
    </>
  )
}
