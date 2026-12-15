"use client"

import { SIGNS } from "@/lib/astro/constants"
import type { ChartInteraction, ChartPlanet } from "../chart-types"
import { HouseShape, PlanetLabel } from "../chart-parts"
import { useTr } from "@/lib/i18n"

interface SouthIndianChartProps {
  ascendantSign: number
  planets: ChartPlanet[]
  title?: string
  className?: string
  /** Larger planet names, for charts drawn in a narrow space such as the chat. */
  compact?: boolean
  interaction?: ChartInteraction
}

/** Fixed sign positions in the 4×4 grid: [sign, column, row]. */
const CELLS: [number, number, number][] = [
  [11, 0, 0],
  [0, 1, 0],
  [1, 2, 0],
  [2, 3, 0],
  [3, 3, 1],
  [4, 3, 2],
  [5, 3, 3],
  [6, 2, 3],
  [7, 1, 3],
  [8, 0, 3],
  [9, 0, 2],
  [10, 0, 1],
]

const S = 100
/** Text size and line height for the planets of one 100 × 100 cell; five or more go in two columns. */
const fit = (n: number, compact?: boolean) => (n <= 3 ? [compact ? 19 : 17, 20] : n === 4 ? [15, 18] : [13, 15])

export function SouthIndianChart({ ascendantSign, planets, title, className, compact, interaction: ix }: SouthIndianChartProps) {
  const tr = useTr()
  return (
    <svg viewBox="-4 -4 408 408" className={className ?? "h-auto w-full max-w-[520px]"} role={ix ? "group" : "img"} aria-label={tr(title ?? "South Indian chart")}>
      <rect x="0" y="0" width="400" height="400" fill="#FFFDF5" stroke="#B8860B" strokeWidth="2.5" rx="4" />
      {CELLS.map(([sign, col, row]) => {
        const x = col * S
        const y = row * S
        const isAsc = sign === ascendantSign
        const inSign = ix?.values ? [] : planets.filter((p) => p.sign === sign)
        const [size, lineH] = fit(inSign.length, compact)
        return (
          <g key={sign}>
            <HouseShape sign={sign} base={isAsc ? "#FEF3C7" : "#FFFDF5"} ix={ix} draw={(p) => <rect x={x} y={y} width={S} height={S} stroke="#D4AF37" strokeWidth="1.2" {...p} />} />
            {isAsc && <line x1={x} y1={y + 22} x2={x + 22} y2={y} stroke="#B45309" strokeWidth="1.5" className="pointer-events-none" />}
            <text x={x + S - 6} y={y + 15} textAnchor="end" fontSize="12.5" fill="#78350F" fontWeight="600" className="pointer-events-none">
              {tr(SIGNS[sign].abbr)}
            </text>
            {isAsc && (
              <text x={x + 6} y={y + S - 8} fontSize="12.5" fill="#B45309" fontWeight="700">
                {tr("Asc")}
              </text>
            )}
            {ix?.values && (
              <text x={x + S / 2} y={y + S / 2 + 4} textAnchor="middle" dominantBaseline="middle" fontSize="24" fontWeight="700" fill="#292524" className="pointer-events-none">
                {ix.values[sign]}
              </text>
            )}
            {inSign.map((p, k) => (
              <PlanetLabel key={p.id} planet={p} x={x + S / 2 + (inSign.length < 5 ? 0 : k < Math.ceil(inSign.length / 2) ? -23 : 23)} y={y + 28 + (inSign.length < 5 ? k : k % Math.ceil(inSign.length / 2)) * lineH} size={size} ix={ix} />
            ))}
          </g>
        )
      })}
      <text x="200" y="196" textAnchor="middle" fontSize="15" fontWeight="700" fill="#92400E">
        {tr(title ?? "Rashi")}
      </text>
      <text x="200" y="216" textAnchor="middle" fontSize="12" fill="#92400E">
        {tr("South Indian")}
      </text>
    </svg>
  )
}
