"use client"

import { SIGNS } from "@/lib/astro/constants"
import type { ChartPlanet } from "../chart-types"
import { PLANET_COLORS } from "../chart-types"

interface SouthIndianChartProps {
  ascendantSign: number
  planets: ChartPlanet[]
  title?: string
  className?: string
  /** Larger planet names, for charts drawn in a narrow space such as the chat. */
  compact?: boolean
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

export function SouthIndianChart({ ascendantSign, planets, title, className, compact }: SouthIndianChartProps) {
  return (
    <svg viewBox="-4 -4 408 408" className={className ?? "w-full max-w-[520px] h-auto"} role="img" aria-label={title ?? "South Indian chart"}>
      <rect x="0" y="0" width="400" height="400" fill="#FFFDF5" stroke="#B8860B" strokeWidth="2.5" rx="4" />
      {CELLS.map(([sign, col, row]) => {
        const x = col * S
        const y = row * S
        const isAsc = sign === ascendantSign
        const inSign = planets.filter((p) => p.sign === sign)
        const big = compact && inSign.length <= 3
        return (
          <g key={sign}>
            <rect x={x} y={y} width={S} height={S} fill={isAsc ? "#FEF3C7" : "transparent"} stroke="#D4AF37" strokeWidth="1.2" />
            {isAsc && <line x1={x} y1={y + 22} x2={x + 22} y2={y} stroke="#B45309" strokeWidth="1.5" />}
            <text x={x + S - 6} y={y + 13} textAnchor="end" fontSize="10" fill="#92400E" opacity="0.7" fontWeight="600">
              {SIGNS[sign].abbr}
            </text>
            {isAsc && (
              <text x={x + 6} y={y + S - 8} fontSize="10" fill="#B45309" fontWeight="700">
                Asc
              </text>
            )}
            {inSign.map((p, k) => (
              <text
                key={p.id}
                x={x + S / 2}
                y={y + 34 + k * (big ? 20 : 15)}
                textAnchor="middle"
                fontSize={big ? 19 : compact ? 15 : 13}
                fontWeight="700"
                fill={PLANET_COLORS[p.id] ?? "#1F2937"}
              >
                <title>{`${p.id}${p.degreeLabel ? ` ${p.degreeLabel}` : ""}${p.retrograde ? " (retrograde)" : ""}`}</title>
                {p.abbr}
                {p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? "ᴿ" : ""}
                {p.degreeLabel ? <tspan fontSize="9" fontWeight="500" fill="#6B7280">{` ${p.degreeLabel}`}</tspan> : null}
              </text>
            ))}
          </g>
        )
      })}
      <text x="200" y="196" textAnchor="middle" fontSize="15" fontWeight="700" fill="#92400E">
        {title ?? "Rashi"}
      </text>
      <text x="200" y="216" textAnchor="middle" fontSize="10" fill="#B45309" opacity="0.8">
        South Indian
      </text>
    </svg>
  )
}
