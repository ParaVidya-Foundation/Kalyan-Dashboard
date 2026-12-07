"use client"

import { Fragment, useState } from "react"
import { ChevronRight } from "lucide-react"
import { SEVEN_PLANETS, SIGNS } from "@/lib/astro/constants"
import { activePeriods, type DashaPeriod } from "@/lib/astro/dasha"
import { formatDms } from "@/lib/astro/math"
import type { BirthChart } from "@/lib/astro/types"

const th = "px-3 py-2 text-left font-medium text-gray-600"
const td = "px-3 py-2"

export function TableShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
      <table className="w-full text-sm">{children}</table>
    </div>
  )
}

const DIGNITY_STYLE: Record<string, string> = {
  exalted: "bg-green-100 text-green-800",
  moolatrikona: "bg-emerald-100 text-emerald-800",
  own: "bg-blue-100 text-blue-800",
  friend: "bg-sky-50 text-sky-700",
  neutral: "bg-gray-100 text-gray-700",
  enemy: "bg-orange-100 text-orange-800",
  debilitated: "bg-red-100 text-red-800",
}

export function PlanetTable({ chart }: { chart: BirthChart }) {
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          <th className={th}>Planet</th>
          <th className={th}>Sign</th>
          <th className={th}>Degree</th>
          <th className={th}>Nakshatra</th>
          <th className={th}>Pada</th>
          <th className={th}>Nak. lord</th>
          <th className={th}>House</th>
          <th className={th}>Dignity</th>
          <th className={th}>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-t border-gray-100 bg-yellow-50/40">
          <td className={`${td} font-medium`}>Ascendant</td>
          <td className={td}>{chart.ascendant.signName}</td>
          <td className={`${td} tabular-nums`}>{formatDms(chart.ascendant.degree)}</td>
          <td className={td}>{chart.ascendant.nakshatra}</td>
          <td className={td}>{chart.ascendant.pada}</td>
          <td className={td}>{chart.ascendant.nakshatraLord}</td>
          <td className={td}>1</td>
          <td className={td} colSpan={2} />
        </tr>
        {chart.planets.map((p) => (
          <tr key={p.id} className="border-t border-gray-100">
            <td className={`${td} font-medium`}>{p.id}</td>
            <td className={td}>{p.signName}</td>
            <td className={`${td} tabular-nums`}>{formatDms(p.degree)}</td>
            <td className={td}>{p.nakshatra}</td>
            <td className={td}>{p.pada}</td>
            <td className={td}>{p.nakshatraLord}</td>
            <td className={td}>{p.house}</td>
            <td className={td}>
              <span className={`rounded px-2 py-0.5 text-xs capitalize ${DIGNITY_STYLE[p.dignity]}`}>{p.dignity}</span>
            </td>
            <td className={`${td} text-xs text-gray-600`}>
              {[p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? "Retrograde" : null, p.combust ? "Combust" : null].filter(Boolean).join(", ") || "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  )
}

export function HouseTable({ chart }: { chart: BirthChart }) {
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          <th className={th}>House</th>
          <th className={th}>Sign</th>
          <th className={th}>Lord</th>
          <th className={th}>Lord placed in</th>
          <th className={th}>Occupants</th>
          <th className={th}>SAV bindus</th>
        </tr>
      </thead>
      <tbody>
        {chart.houses.map((h) => (
          <tr key={h.house} className="border-t border-gray-100">
            <td className={`${td} font-medium`}>{h.house}</td>
            <td className={td}>{h.signName}</td>
            <td className={td}>{h.lord}</td>
            <td className={td}>House {h.lordHouse}</td>
            <td className={td}>{h.planets.join(", ") || "—"}</td>
            <td className={`${td} tabular-nums`}>{chart.ashtakavarga.sav[h.sign]}</td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  )
}

function fmtDate(iso: string) {
  return iso.slice(0, 10)
}

function DashaRows({ periods, depth, activeChain }: { periods: DashaPeriod[]; depth: number; activeChain: DashaPeriod[] }) {
  const [open, setOpen] = useState<string | null>(() => activeChain[depth]?.start ?? null)
  return (
    <>
      {periods.map((p) => {
        const isActive = activeChain[depth] === p
        const expandable = !!p.sub?.length
        const isOpen = open === p.start
        return (
          <Fragment key={p.start}>
            <tr className={`border-t border-gray-100 ${isActive ? "bg-yellow-50" : ""}`}>
              <td className={td} style={{ paddingLeft: 12 + depth * 20 }}>
                {expandable ? (
                  <button type="button" onClick={() => setOpen(isOpen ? null : p.start)} className="inline-flex items-center gap-1 font-medium text-gray-900">
                    <ChevronRight className={`h-4 w-4 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                    {p.lord}
                  </button>
                ) : (
                  <span className="pl-5">{p.lord}</span>
                )}
                {isActive && <span className="ml-2 rounded bg-yellow-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-yellow-900">Now</span>}
              </td>
              <td className={`${td} tabular-nums`}>{fmtDate(p.start)}</td>
              <td className={`${td} tabular-nums`}>{fmtDate(p.end)}</td>
              <td className={`${td} tabular-nums text-gray-600`}>{p.years >= 1 ? `${p.years.toFixed(2)} y` : `${Math.round(p.years * 365.25)} d`}</td>
            </tr>
            {expandable && isOpen && <DashaRows periods={p.sub!} depth={depth + 1} activeChain={activeChain} />}
          </Fragment>
        )
      })}
    </>
  )
}

export function DashaTable({ periods }: { periods: DashaPeriod[] }) {
  const chain = activePeriods(periods, new Date())
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          <th className={th}>Period</th>
          <th className={th}>Start</th>
          <th className={th}>End</th>
          <th className={th}>Length</th>
        </tr>
      </thead>
      <tbody>
        <DashaRows periods={periods} depth={0} activeChain={chain} />
      </tbody>
    </TableShell>
  )
}

export function AshtakavargaTable({ chart }: { chart: BirthChart }) {
  const { bav, sav } = chart.ashtakavarga
  return (
    <TableShell>
      <thead className="bg-gray-50">
        <tr>
          <th className={th}>Sign</th>
          {SEVEN_PLANETS.map((p) => (
            <th key={p} className={th}>
              {p.slice(0, 3)}
            </th>
          ))}
          <th className={`${th} text-gray-900`}>SAV</th>
        </tr>
      </thead>
      <tbody>
        {SIGNS.map((s) => (
          <tr key={s.index} className={`border-t border-gray-100 ${s.index === chart.ascendant.sign ? "bg-yellow-50/60" : ""}`}>
            <td className={`${td} font-medium`}>
              {s.name}
              {s.index === chart.ascendant.sign ? <span className="ml-1 text-xs text-yellow-700">(Asc)</span> : null}
            </td>
            {SEVEN_PLANETS.map((p) => (
              <td key={p} className={`${td} tabular-nums`}>
                {bav[p][s.index]}
              </td>
            ))}
            <td className={`${td} font-semibold tabular-nums ${sav[s.index] >= 28 ? "text-green-700" : sav[s.index] < 25 ? "text-red-700" : ""}`}>{sav[s.index]}</td>
          </tr>
        ))}
        <tr className="border-t-2 border-gray-200 bg-gray-50">
          <td className={`${td} font-medium`}>Total</td>
          {SEVEN_PLANETS.map((p) => (
            <td key={p} className={`${td} font-medium tabular-nums`}>
              {bav[p].reduce((a, b) => a + b, 0)}
            </td>
          ))}
          <td className={`${td} font-semibold tabular-nums`}>{sav.reduce((a, b) => a + b, 0)}</td>
        </tr>
      </tbody>
    </TableShell>
  )
}

export function PanchangCard({ chart }: { chart: BirthChart }) {
  const p = chart.panchang
  const tz = chart.input.place.timezone
  const fmt = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "—"
  const rows: [string, string][] = [
    ["Vara", `${p.vara.name} (${p.vara.lord})`],
    ["Tithi", `${p.tithi.paksha} ${p.tithi.name} (${Math.round(p.tithi.elapsed * 100)}% elapsed)`],
    ["Nakshatra", `${p.nakshatra.name} pada ${p.nakshatra.pada} · lord ${p.nakshatra.lord}`],
    ["Yoga", p.yoga.name],
    ["Karana", p.karana.name],
    ["Sunrise / Sunset", `${fmt(p.sunrise)} / ${fmt(p.sunset)}`],
  ]
  return (
    <TableShell>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-t border-gray-100 first:border-t-0">
            <td className={`${td} w-40 font-medium text-gray-600`}>{k}</td>
            <td className={td}>{v}</td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  )
}
