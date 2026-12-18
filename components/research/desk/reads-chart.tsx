import type { Overview } from "@/lib/research/types"

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso))

/** Bars, one per day. Each names its day and number for mouse, keyboard and screen readers through its title. */
export function ReadsChart({ reads }: { reads: Overview["reads"] }) {
  const most = Math.max(1, ...reads.map((r) => r.count))
  const peak = reads.find((r) => r.count === most)
  return (
    <figure>
      <svg viewBox="0 0 600 140" className="h-auto w-full" role="img" aria-label={peak ? `Daily reads. The most was ${most} on ${day(peak.day)}.` : "No reads yet."}>
        <line x1="0" x2="600" y1="130.5" y2="130.5" className="stroke-stone-300" />
        {reads.map((r, i) => {
          const height = (r.count / most) * 115
          return (
            <g key={r.day}>
              <title>{`${day(r.day)}: ${r.count}`}</title>
              <rect x={i * 20} y="0" width="20" height="130" fill="transparent" />
              {r.count > 0 && <rect x={i * 20 + 3} y={130 - height} width="14" height={height} rx="3" className="fill-amber-700" />}
            </g>
          )
        })}
        {peak && <text x={Math.min(Math.max(reads.indexOf(peak) * 20 + 10, 12), 588)} y="11" textAnchor="middle" className="fill-stone-700 text-[12px]">{most}</text>}
      </svg>
      <figcaption className="flex justify-between text-xs text-stone-600"><span>{reads[0] && day(reads[0].day)}</span><span>Today</span></figcaption>
    </figure>
  )
}
