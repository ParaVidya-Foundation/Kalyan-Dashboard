import Link from "next/link"
import { Empty, Heading, When } from "@/components/research/library/kit"
import { btn, CARD } from "@/components/research/library/styles"
import type { LogEntry } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function LogPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams
  const log = await asUser<LogEntry[]>("research_audit", { p_before: /^\d{1,15}$/.test(before ?? "") ? Number(before) : null })
  return (
    <>
      <Heading title="Log">Every change by staff, newest first. Entries can&apos;t be edited or removed here.</Heading>
      {log.length ? (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-stone-200 text-stone-600"><tr>{["When", "Who", "What", "On", "Details"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-stone-200 text-stone-800">
              {log.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3"><When at={l.createdAt} time /></td>
                  <td className="px-4 py-3">{l.actor ?? "Unknown"}</td>
                  <td className="px-4 py-3">{l.action.replace(/^research\./, "").replaceAll("_", " ")}</td>
                  <td className="px-4 py-3">{l.targetType === "research_paper" && l.targetId ? <Link className="text-amber-800 underline" href={`/admin/research/papers/${l.targetId}`}>Paper</Link> : l.targetType?.replace(/^research_/, "")}</td>
                  <td className="break-all px-4 py-3 text-xs text-stone-600">{l.metadata && Object.keys(l.metadata).length ? JSON.stringify(l.metadata) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nothing logged yet" />
      )}
      {log.length === 50 && <Link href={`/admin/research/log?before=${log.at(-1)!.id}`} className={btn("plain")}>Older entries</Link>}
    </>
  )
}
