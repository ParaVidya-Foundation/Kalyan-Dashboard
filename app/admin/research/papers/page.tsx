import Link from "next/link"
import Form from "next/form"
import { Empty, Heading, Pill, SelectField, StatusPill, TextField, When } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, CARD, LINK } from "@/components/research/library/styles"
import { pageOf } from "@/lib/research/search"
import { STATUS, type DeskPaper } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

const VIEWS: [string, string][] = [["open", "Everything open"], ["update", "New versions"], ...Object.entries(STATUS).filter(([k]) => k !== "draft"), ["all", "All"]]

export default async function DeskPapersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const query = await searchParams
  const status = VIEWS.some(([k]) => k === query.status) ? String(query.status) : "open"
  const q = typeof query.q === "string" ? query.q.slice(0, 200) : ""
  const page = pageOf(query.page)
  const { total, items } = await asUser<{ total: number; items: DeskPaper[] }>("research_desk", { p: { status, q, page } })
  const href = (n: number) => `/admin/research/papers?${new URLSearchParams({ status, ...(q ? { q } : {}), page: String(n) })}`
  return (
    <>
      <Heading title="Papers" action={<Link href="/research/my/submissions/new" className={btn("plain")}>New paper</Link>} />
      <Form action="/admin/research/papers" className="flex flex-wrap items-end gap-3">
        <SelectField key={status} name="status" label="Show" options={VIEWS} defaultValue={status} className="w-56" />
        <TextField name="q" type="search" label="Title contains" defaultValue={q} className="min-w-48 flex-1 sm:max-w-sm" />
        <button className={btn("plain")}>Show</button>
      </Form>
      {items.length ? (
        <ul className={`${CARD} divide-y divide-stone-200`}>
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
              <div className="min-w-0 flex-1 basis-72">
                <Link href={`/admin/research/papers/${p.id}`} className={LINK}>{p.title}</Link>
                <p className="mt-0.5 text-sm text-stone-700">{p.authors.map((a) => a.name).join(", ")}</p>
                <p className="text-xs text-stone-600">{p.submittedAt && <>Submitted <When at={p.submittedAt} />, </>}changed <When at={p.updatedAt} /></p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.own && <Pill>Your own paper</Pill>}
                {p.reviews > 0 && <Pill>{p.reports} of {p.reviews} reports</Pill>}
                {p.consent > 0 && p.status !== "published" && <Pill tone="bg-amber-50 text-amber-900 ring-amber-300">{p.consent} {p.consent === 1 ? "co-author" : "co-authors"} to agree</Pill>}
                <StatusPill status={p.status} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="Nothing here">No papers with this status{q && " and title"}.</Empty>
      )}
      <Pager page={page} pages={Math.ceil(total / 25)} previous={href(page - 1)} next={href(page + 1)} />
    </>
  )
}
