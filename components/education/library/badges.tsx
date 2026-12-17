import { CircleHelp, FilePen, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTr, type Translate } from "@/lib/i18n"
import type { EntryStatus, Level, RefKind } from "@/lib/library"

const STATUS: Record<EntryStatus, { label: string; title: string; className: string; Icon: typeof ShieldCheck }> = {
  reviewed: { label: "Reviewed", title: "Checked by an astrologer against the cited sources", className: "border-emerald-200 bg-emerald-50 text-emerald-800", Icon: ShieldCheck },
  draft: { label: "Not yet reviewed", title: "Written from standard references; not yet reviewed by an astrologer", className: "border-stone-200 bg-stone-50 text-stone-600", Icon: FilePen },
  uncertain: { label: "Disputed or uncertain", title: "Traditions disagree, or a point could not be confirmed. The entry says which.", className: "border-amber-300 bg-amber-50 text-amber-900", Icon: CircleHelp },
}

export function StatusBadge({ status, compact }: { status: EntryStatus; compact?: boolean }) {
  const tr = useTr()
  const s = STATUS[status]
  return (
    <span title={tr(s.title)} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", s.className)}>
      <s.Icon className="size-3" aria-hidden />
      {compact && status === "uncertain" ? tr("Uncertain") : tr(s.label)}
    </span>
  )
}

const LEVEL: Record<Level, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" }
export function LevelBadge({ level }: { level: Level }) {
  const tr = useTr()
  return <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">{tr(LEVEL[level])}</span>
}

const KIND: Record<RefKind, { label: string; className: string }> = {
  classical: { label: "Classical text", className: "bg-amber-100 text-amber-900" },
  commentary: { label: "Commentary", className: "bg-orange-100 text-orange-900" },
  modern: { label: "Modern", className: "bg-sky-100 text-sky-900" },
  tradition: { label: "Living tradition", className: "bg-violet-100 text-violet-900" },
}
export function KindBadge({ kind }: { kind: RefKind }) {
  const tr = useTr()
  return <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide", KIND[kind].className)}>{tr(KIND[kind].label)}</span>
}
export const levelLabel = (l: Level, tr: Translate = (x: string) => x) => tr(LEVEL[l])
export const statusLabel = (s: EntryStatus, tr: Translate = (x: string) => x) => tr(STATUS[s].label)
