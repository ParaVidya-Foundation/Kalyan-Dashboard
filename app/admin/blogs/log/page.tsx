import Link from "next/link"
import { Empty, Heading, When } from "@/components/research/library/kit"
import { btn, CARD, LINK } from "@/components/research/library/styles"
import type { LogLine } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

/** Only what differs between before and after. */
function changes(l: LogLine): string {
  const show = (v: unknown) => (v === null || v === undefined ? "nothing" : typeof v === "object" ? JSON.stringify(v) : String(v))
  return [...new Set([...Object.keys(l.old ?? {}), ...Object.keys(l.new ?? {})])]
    .filter((k) => !/^(id|created_at|updated_at)$/.test(k) && show(l.old?.[k]) !== show(l.new?.[k])).map((k) => `${k}: ${show(l.old?.[k])} → ${show(l.new?.[k])}`.slice(0, 200)).join("; ")
}

export default async function BlogLogPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const before = Number((await searchParams).before)
  const lines = await asUser<LogLine[]>("blog_log_list", { p_before: Number.isSafeInteger(before) && before > 0 ? before : null })
  return (
    <>
      <Heading title="Log">Everything administrators did here. Nobody can change or delete these lines.</Heading>
      {lines.length ? (
        <ul className="space-y-2">
          {lines.map((l) => (
            <li key={l.id} className={`${CARD} p-4 text-sm`}>
              <p><span className="font-medium">{l.admin ?? "Former administrator"}</span> · {l.action.replaceAll("_", " ")}{l.blog && <> · <Link href={`/admin/blogs/${l.blog}`} className={LINK}>{l.title || "Untitled"}</Link></>} · <span className="text-stone-600"><When at={l.at} time /></span></p>
              {changes(l) && <p className="mt-1 break-words text-stone-600">{changes(l)}</p>}
            </li>
          ))}
        </ul>
      ) : <Empty title="Nothing yet" />}
      {lines.length === 50 && <Link href={`/admin/blogs/log?before=${lines.at(-1)!.id}`} className={btn("plain")}>Earlier</Link>}
    </>
  )
}
