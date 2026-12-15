"use client"

import type { ChartInteraction, ChartPlanet } from "../chart-types"
import { HouseShape, PlanetLabel } from "../chart-parts"
import { useTr } from "@/lib/i18n"

interface NorthIndianChartProps {
  ascendantSign: number
  planets: ChartPlanet[]
  title?: string
  className?: string
  /** Larger planet names, for charts drawn in a narrow space such as the chat. */
  compact?: boolean
  interaction?: ChartInteraction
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
const HOUSES: { poly: Pt[]; center: Pt; signAt: Pt; edge?: "top" | "bottom" }[] = [
  { poly: [T, q2, C, q1], center: [200, 95], signAt: [200, 178] },
  { poly: [TL, T, q1], center: [100, 38], signAt: [100, 86], edge: "top" },
  { poly: [TL, q1, L], center: [38, 100], signAt: [86, 104] },
  { poly: [L, q1, C, q4], center: [100, 200], signAt: [180, 204] },
  { poly: [L, q4, BL], center: [38, 300], signAt: [86, 304] },
  { poly: [BL, q4, B], center: [100, 360], signAt: [100, 318], edge: "bottom" },
  { poly: [B, q4, C, q3], center: [200, 305], signAt: [200, 226] },
  { poly: [B, q3, BR], center: [300, 360], signAt: [300, 318], edge: "bottom" },
  { poly: [BR, q3, R], center: [362, 300], signAt: [314, 304] },
  { poly: [R, q3, C, q2], center: [300, 200], signAt: [220, 204] },
  { poly: [R, q2, TR], center: [362, 100], signAt: [314, 104] },
  { poly: [TR, q2, T], center: [300, 38], signAt: [300, 86], edge: "top" },
]

/**
 * Where each planet's name goes. The triangles on the top and bottom edges are only 100 high and
 * narrow towards the middle, so names there run in rows from the wide edge; elsewhere they stack,
 * in two columns when a diamond (the only shape with the width for it) holds more than five.
 */
function slots(h: (typeof HOUSES)[number], n: number, size: number, withDegrees: boolean): Pt[] {
  const lineH = size + (n > 5 ? 1 : 3)
  if (!h.edge && n > 5 && h.center[0] >= 100 && h.center[0] <= 300) {
    const half = Math.ceil(n / 2)
    return Array.from({ length: n }, (_, k) => [h.center[0] + (k < half ? -1 : 1) * size * 1.7, h.center[1] + ((k % half) - (half - 1) / 2) * (size + 4)])
  }
  if (!h.edge) return Array.from({ length: n }, (_, k) => [h.center[0], h.center[1] + (k - (n - 1) / 2) * lineH])
  const gap = size * (withDegrees ? 3.3 : 2.4)
  const rows: number[] = []
  let left = n
  for (let r = 0; left > 0; r++) {
    const width = 200 - 2 * (10 + r * lineH + size)
    const take = Math.min(left, Math.max(1, Math.floor(width / gap)))
    rows.push(take)
    left -= take
  }
  // A single row sits in the middle of the triangle's wide part rather than hugging the edge.
  const first = (rows.length === 1 ? 28 : rows.length === 2 ? 22 : 16) + (size > 14 ? 2 : 0)
  return rows.flatMap((take, r) =>
    Array.from({ length: take }, (_, k): Pt => {
      const d = first + r * lineH
      return [h.center[0] + (k - (take - 1) / 2) * gap, h.edge === "top" ? d : 400 - d]
    }),
  )
}

export function NorthIndianChart({ ascendantSign, planets, title, className, compact, interaction: ix }: NorthIndianChartProps) {
  const tr = useTr()
  return (
    <svg viewBox="-4 -4 408 408" className={className ?? "h-auto w-full max-w-[520px]"} role={ix ? "group" : "img"} aria-label={tr(title ?? "North Indian chart")}>
      <rect x="0" y="0" width="400" height="400" fill="#FFFDF5" stroke="#B8860B" strokeWidth="2.5" rx="4" />
      {HOUSES.map((h, i) => (
        <HouseShape
          key={i}
          sign={(ascendantSign + i) % 12}
          base={i === 0 ? "#FEF3C7" : "#FFFDF5"}
          ix={ix}
          draw={(p) => <polygon points={h.poly.map((q) => q.join(",")).join(" ")} stroke="#D4AF37" strokeWidth="1.2" {...p} />}
        />
      ))}
      {HOUSES.map((h, i) => {
        const sign = (ascendantSign + i) % 12
        const inHouse = ix?.values ? [] : planets.filter((p) => p.sign === sign)
        const size = compact ? (inHouse.length <= 4 ? 19 : 15) : inHouse.length <= 4 ? 17 : 14
        const at = slots(h, inHouse.length, size, inHouse.some((p) => !!p.degreeLabel))
        return (
          <g key={`h${i}`}>
            <text x={h.signAt[0]} y={h.signAt[1]} textAnchor="middle" dominantBaseline="middle" fontSize="13" fill="#78350F" fontWeight="600" className="pointer-events-none">
              {sign + 1}
            </text>
            {i === 0 && (
              <text x={200} y={inHouse.length || ix?.values ? 40 : 95} textAnchor="middle" fontSize="13" fill="#B45309" fontWeight="700" className="pointer-events-none">
                {tr("Asc")}
              </text>
            )}
            {ix?.values && (
              <text x={h.center[0]} y={h.center[1]} textAnchor="middle" dominantBaseline="middle" fontSize="24" fontWeight="700" fill="#292524" className="pointer-events-none">
                {ix.values[sign]}
              </text>
            )}
            {inHouse.map((p, k) => (
              <PlanetLabel key={p.id} planet={p} x={at[k][0]} y={at[k][1]} size={size} ix={ix} />
            ))}
          </g>
        )
      })}
    </svg>
  )
}
