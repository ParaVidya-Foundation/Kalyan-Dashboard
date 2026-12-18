import Link from "next/link"
import { Heading, Section } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { ReadsChart } from "@/components/research/desk/reads-chart"
import { paperHref, STATUS, type Overview, type PaperStatus } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function DeskPage() {
  const o = await asUser<Overview>("research_overview")
  const papers = (status: string) => `/admin/research/papers?status=${status}`
  const waiting: [string, number, string][] = [
    ["Submitted, not looked at yet", o.status.submitted ?? 0, papers("submitted")], ["In screening", o.status.screening ?? 0, papers("screening")], ["In review", o.status.review ?? 0, papers("review")],
    ["Approved, ready to publish", o.status.approved ?? 0, papers("approved")], ["New versions of published papers", o.updates, papers("update")], ["Articles to check", o.articles, "/admin/research/articles"],
    ["Open reports", o.reports, "/admin/research/reports"], ["Overdue reviews", o.overdue, papers("review")],
  ]
  const total = o.reads.reduce((n, d) => n + d.count, 0)
  return (
    <>
      <Heading title="Editorial desk" />
      <Section title="Waiting for you">
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {waiting.map(([text, n, href]) => (
            <li key={text} className="border-b border-stone-200 last:border-0">
              <Link href={href} className="flex min-h-12 items-center justify-between gap-4 text-sm text-stone-800 hover:text-amber-800"><span>{text}</span><span className={`tabular-nums ${n ? "text-lg font-semibold text-stone-900" : "text-stone-500"}`}>{n}</span></Link>
            </li>
          ))}
        </ul>
      </Section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Reads in the last 30 days">
          <p className="mb-4 text-sm text-stone-700"><b className="font-playfair text-2xl font-semibold text-stone-900">{total}</b> {total === 1 ? "read" : "reads"}, counted once per reader, paper and day. Authors&apos; own reads don&apos;t count.</p>
          <ReadsChart reads={o.reads} />
        </Section>
        <Section title="Library">
          <dl className="space-y-2 text-sm">
            {(["published", "archived", "rejected", "withdrawn", "revision"] as PaperStatus[]).map((s) => <div key={s} className="flex justify-between"><dt className="text-stone-700">{STATUS[s]}</dt><dd className="font-semibold tabular-nums">{o.status[s] ?? 0}</dd></div>)}
            <div className="flex justify-between"><dt className="text-stone-700">Researchers</dt><dd className="font-semibold tabular-nums">{o.researchers}</dd></div>
          </dl>
        </Section>
      </div>
      <section className={`${CARD} p-5 sm:p-6`}>
        <h2 className="mb-3 font-playfair text-xl font-semibold text-stone-900">Most read</h2>
        {o.top.length ? <ol className="divide-y divide-stone-200 text-sm">{o.top.map((p) => <li key={p.slug} className="flex justify-between gap-4 py-2.5"><Link href={paperHref(p.slug)} className={LINK}>{p.title}</Link><span className="tabular-nums text-stone-700">{p.reads}</span></li>)}</ol> : <p className="text-sm text-stone-600">No reads yet.</p>}
      </section>
    </>
  )
}
