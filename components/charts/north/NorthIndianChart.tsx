"use client"

import type { ChartPlanet } from "../chart-types"
import { PLANET_COLORS } from "../chart-types"

interface NorthIndianChartProps {
  ascendantSign: number
  planets: ChartPlanet[]
  title?: string
  className?: string
  /** Larger planet names, for charts drawn in a narrow space such as the chat. */
  compact?: boolean
}

type Pt = [number, number]
const T: Pt = [200, 0]
const R: Pt = [400, 200]
const B: Pt = [200, 400]
const L: Pt = [0, 200]
const C: Pt = [200, 200]
const TL: Pt = [0, 0]
const TR: Pt = [400, 0]
const BR: Pt = [400, 400]
const BL: Pt = [0, 400]
const q1: Pt = [100, 100]
const q2: Pt = [300, 100]
const q3: Pt = [300, 300]
const q4: Pt = [100, 300]

/** House polygons (1 = top diamond, counter-clockwise), label centre and sign-number anchor. */
const HOUSES: { poly: Pt[]; center: Pt; signAt: Pt }[] = [
  { poly: [T, q2, C, q1], center: [200, 95], signAt: [200, 178] },
  { poly: [TL, T, q1], center: [100, 38], signAt: [100, 86] },
  { poly: [TL, q1, L], center: [38, 100], signAt: [86, 104] },
  { poly: [L, q1, C, q4], center: [100, 200], signAt: [180, 204] },
  { poly: [L, q4, BL], center: [38, 300], signAt: [86, 304] },
  { poly: [BL, q4, B], center: [100, 360], signAt: [100, 322] },
  { poly: [B, q4, C, q3], center: [200, 305], signAt: [200, 230] },
  { poly: [B, q3, BR], center: [300, 360], signAt: [300, 322] },
  { poly: [BR, q3, R], center: [362, 300], signAt: [314, 304] },
  { poly: [R, q3, C, q2], center: [300, 200], signAt: [220, 204] },
  { poly: [R, q2, TR], center: [362, 100], signAt: [314, 104] },
  { poly: [TR, q2, T], center: [300, 38], signAt: [300, 86] },
]

export function NorthIndianChart({ ascendantSign, planets, title, className, compact }: NorthIndianChartProps) {
  return (
    <svg viewBox="-4 -4 408 408" className={className ?? "w-full max-w-[520px] h-auto"} role="img" aria-label={title ?? "North Indian chart"}>
      <rect x="0" y="0" width="400" height="400" fill="#FFFDF5" stroke="#B8860B" strokeWidth="2.5" rx="4" />
      {HOUSES.map((h, i) => (
        <polygon key={i} points={h.poly.map((p) => p.join(",")).join(" ")} fill={i === 0 ? "#FEF3C7" : "transparent"} stroke="#D4AF37" strokeWidth="1.2" />
      ))}
      {HOUSES.map((h, i) => {
        const sign = (ascendantSign + i) % 12
        const inHouse = planets.filter((p) => p.sign === sign)
        const big = compact && inHouse.length <= 4
        const lineH = big ? 20 : 15
        const startY = h.center[1] - ((inHouse.length - 1) * lineH) / 2
        return (
          <g key={`h${i}`}>
            <text x={h.signAt[0]} y={h.signAt[1]} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="#92400E" opacity="0.75" fontWeight="600">
              {sign + 1}
            </text>
            {i === 0 && (
              <text x={200} y={inHouse.length ? 40 : 95} textAnchor="middle" fontSize="11" fill="#B45309" fontWeight="700">
                Asc
              </text>
            )}
            {inHouse.map((p, k) => (
              <text
                key={p.id}
                x={h.center[0]}
                y={startY + k * lineH}
                textAnchor="middle"
                dominantBaseline="middle"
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
    </svg>
  )
}
