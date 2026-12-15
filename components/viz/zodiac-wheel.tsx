"use client"

import { useMemo } from "react"
import { PLANET_ABBR, SIGNS, type PlanetId } from "@/lib/astro/constants"
import type { ChartInteraction } from "@/components/charts/chart-types"
import { PLANET_COLORS, tint } from "@/lib/viz/planets"
import { spreadAngles } from "@/lib/viz/read"
import { useTr } from "@/lib/i18n"

export interface WheelPoint {
  id: string
  abbr: string
  longitude: number
  color: string
  retrograde?: boolean
  /** Set for planets that can be selected. */
  planet?: PlanetId
}

export const planetPoint = (p: { id: PlanetId; longitude: number; retrograde?: boolean }): WheelPoint => ({
  id: p.id,
  abbr: PLANET_ABBR[p.id],
  longitude: p.longitude,
  color: PLANET_COLORS[p.id],
  retrograde: p.retrograde && p.id !== "Rahu" && p.id !== "Ketu",
  planet: p.id,
})

const C = 220
const ELEMENT_FILL = { fire: "#FDE7D9", earth: "#E6F2E0", air: "#FBF3D0", water: "#DFEBFA" } as const

/**
 * Round zodiac at true degrees: the Lagna's sign starts on the left and houses run anti-clockwise.
 * A short line joins each badge to its exact degree; crowded badges move apart, the lines do not.
 */
export function ZodiacWheel({ ascendant, points, outer, interaction: ix, outerInteraction, label }: {
  /** Sidereal longitude of the Lagna. */
  ascendant: number
  points: WheelPoint[]
  /** A second ring outside the first, e.g. today's transits. */
  outer?: WheelPoint[]
  interaction?: ChartInteraction
  /** Separate tooltips and names for the second ring; defaults to `interaction`. */
  outerInteraction?: ChartInteraction
  label: string
}) {
  const tr = useTr()
  const ascSign = Math.floor(ascendant / 30) % 12
  const at = useMemo(() => {
    const start = ascSign * 30
    return (lon: number, r: number): [number, number] => {
      const a = ((180 + lon - start) * Math.PI) / 180
      return [C + r * Math.cos(a), C - r * Math.sin(a)]
    }
  }, [ascSign])

  const sector = (sign: number, r0: number, r1: number) => {
    const [ax, ay] = at(sign * 30, r1)
    const [bx, by] = at(sign * 30 + 30, r1)
    const [cx, cy] = at(sign * 30 + 30, r0)
    const [dx, dy] = at(sign * 30, r0)
    return `M${ax},${ay}A${r1},${r1} 0 0 0 ${bx},${by}L${cx},${cy}A${r0},${r0} 0 0 1 ${dx},${dy}Z`
  }

  const rings = outer ? [{ pts: outer, r: 152, from: 178, kind: "transit", ix: outerInteraction ?? ix }, { pts: points, r: 104, from: 128, kind: "natal", ix }] : [{ pts: points, r: 140, from: 176, kind: "natal", ix }]
  // One ring leaves room for larger badges than two.
  const R = outer ? 14 : 15
  const ascLine = [at(ascendant, 62), at(ascendant, 178)]

  return (
    <svg viewBox="0 0 440 440" className="h-auto w-full max-w-[540px]" role={ix ? "group" : "img"} aria-label={tr(label)}>
      <circle cx={C} cy={C} r={212} fill="#FFFDF5" stroke="#B8860B" strokeWidth="2" />
      {SIGNS.map((s) => {
        const on = ix?.selection?.kind === "sign" && ix.selection.sign === s.index
        const lit = ix?.lit?.signs.includes(s.index)
        const inner = on ? "#FDE68A" : lit ? tint(ix!.lit!.color, 0.2) : s.index === ascSign ? "#FEF3C7" : "#FFFDF5"
        const body = (
          <>
            <path d={sector(s.index, 62, 178)} fill={inner} stroke="#E4C766" strokeWidth="1" className="transition-[fill] duration-300 group-hover:fill-amber-100 group-focus-visible:stroke-amber-700 group-focus-visible:[stroke-width:3]" />
            <path d={sector(s.index, 178, 212)} fill={ELEMENT_FILL[s.element]} stroke="#D4AF37" strokeWidth="1" />
          </>
        )
        if (!ix) return <g key={s.index}>{body}</g>
        const sel = { kind: "sign", sign: s.index } as const
        return (
          <g
            key={s.index}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={tr(ix.describe(sel))}
            className="group cursor-pointer outline-none"
            onClick={() => ix.onSelect(on ? null : sel)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return
              e.preventDefault()
              ix.onSelect(on ? null : sel)
            }}
            {...ix.tip(sel)}
          >
            {body}
          </g>
        )
      })}

      {/* Nakshatra boundaries: 27 ticks of 13°20' */}
      <g aria-hidden className="pointer-events-none">
        {Array.from({ length: 27 }, (_, i) => {
          const [x1, y1] = at((i * 360) / 27, 178)
          const [x2, y2] = at((i * 360) / 27, 171)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#B8860B" strokeWidth="1" />
        })}
        {outer && <circle cx={C} cy={C} r={128} fill="none" stroke="#D4AF37" strokeDasharray="3 4" />}
        <circle cx={C} cy={C} r={62} fill="#FFFBEB" stroke="#D4AF37" />
        <line x1={ascLine[0][0]} y1={ascLine[0][1]} x2={ascLine[1][0]} y2={ascLine[1][1]} stroke="#B45309" strokeWidth="2" strokeDasharray="5 4" />
        {SIGNS.map((s) => {
          const [x, y] = at(s.index * 30 + 15, 195)
          const [hx, hy] = at(s.index * 30 + 15, 50)
          return (
            <g key={s.index}>
              <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="16" fontWeight="700" fill="#44403C">
                {tr(s.abbr)}
              </text>
              <text x={hx} y={hy} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="600" fill="#78350F">
                {((s.index - ascSign + 12) % 12) + 1}
              </text>
            </g>
          )
        })}
        <text x={C} y={C} textAnchor="middle" dominantBaseline="middle" fontSize="13" fill="#78350F">
          {tr("houses")}
        </text>
      </g>

      {rings.map(({ pts, r, from, kind, ix }) => {
        const lons = spreadAngles(pts.map((p) => p.longitude), ((R * 2 + 2) / (r * Math.PI * 2)) * 360)
        return (
          <g key={kind}>
            {pts.map((p, i) => {
              const [x, y] = at(lons[i], r)
              const [ex, ey] = at(p.longitude, from)
              const [mx, my] = at(p.longitude, from - 6)
              const on = ix?.selection?.kind === "planet" && ix.selection.id === p.planet
              const faded = ix?.selection?.kind === "planet" && !on
              const mark = (
                <>
                  <path d={`M${ex},${ey}L${mx},${my}L${x},${y}`} fill="none" stroke={p.color} strokeWidth="1.4" />
                  <circle cx={ex} cy={ey} r="2.8" fill={p.color} />
                  <circle cx={x} cy={y} r={on ? R + 2 : R} fill={kind === "transit" ? p.color : "#fff"} stroke={kind === "transit" ? "#fff" : p.color} strokeWidth="2" className="transition-[r] duration-200" />
                  <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={R - 1} fontWeight="700" fill={kind === "transit" ? "#fff" : "#292524"}>
                    {tr(p.abbr)}
                  </text>
                  {p.retrograde && (
                    <text x={x + R} y={y - 10} fontSize="11" fontWeight="700" fill="#9F1239">
                      R
                    </text>
                  )}
                </>
              )
              const cls = "outline-none transition-opacity duration-300"
              if (!ix || !p.planet)
                return (
                  <g key={p.id} className={cls}>
                    <title>{tr(p.id)}</title>
                    {mark}
                  </g>
                )
              const sel = { kind: "planet", id: p.planet } as const
              return (
                <g
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={tr(ix.describe(sel))}
                  opacity={faded ? 0.45 : 1}
                  className={`${cls} cursor-pointer [&:focus-visible>circle:last-of-type]:stroke-amber-700 [&:focus-visible>circle:last-of-type]:[stroke-width:4]`}
                  onClick={() => ix.onSelect(on ? null : sel)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return
                    e.preventDefault()
                    ix.onSelect(on ? null : sel)
                  }}
                  {...ix.tip(sel)}
                >
                  {mark}
                </g>
              )
            })}
          </g>
        )
      })}
      <g aria-hidden className="pointer-events-none">
        <rect x={ascLine[1][0] - 13} y={ascLine[1][1] - 8} width="26" height="16" rx="8" fill="#B45309" />
        <text x={ascLine[1][0]} y={ascLine[1][1] + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="700" fill="#fff">
          {tr("Asc")}
        </text>
      </g>
    </svg>
  )
}
