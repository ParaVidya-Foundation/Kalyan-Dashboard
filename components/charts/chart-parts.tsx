"use client"

import type { KeyboardEvent, ReactNode } from "react"
import { tint } from "@/lib/viz/planets"
import { PLANET_COLORS, type ChartInteraction, type ChartPlanet, type ChartSelection } from "./chart-types"
import { useTr } from "@/lib/i18n"

/** Click, Enter and Space for an SVG shape that acts as a button. */
function pressable(ix: ChartInteraction, sel: NonNullable<ChartSelection>, pressed: boolean) {
  const toggle = () => ix.onSelect(pressed ? null : sel)
  return {
    role: "button",
    tabIndex: 0,
    "aria-pressed": pressed,
    "aria-label": ix.describe(sel),
    onClick: toggle,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return
      e.preventDefault()
      toggle()
    },
    ...ix.tip(sel),
  }
}

/** The shape of one house. Children is the polygon or rect itself, given its fill and stroke. */
export function HouseShape({ sign, base, ix, draw }: { sign: number; base: string; ix?: ChartInteraction; draw: (p: { fill: string; className?: string }) => ReactNode }) {
  if (!ix) return <>{draw({ fill: base })}</>
  const on = ix.selection?.kind === "sign" && ix.selection.sign === sign
  const lit = ix.lit?.signs.includes(sign)
  const fill = on ? "#FDE68A" : lit ? tint(ix.lit!.color, 0.2) : (ix.fill?.(sign) ?? base)
  return (
    <g {...pressable(ix, { kind: "sign", sign }, on)} className="group cursor-pointer outline-none">
      {draw({ fill, className: "transition-[fill,stroke-width] duration-300 group-hover:[stroke-width:2.6] group-focus-visible:stroke-amber-700 group-focus-visible:[stroke-width:3.5]" })}
    </g>
  )
}

export function PlanetLabel({ planet, x, y, size, ix }: { planet: ChartPlanet; x: number; y: number; size: number; ix?: ChartInteraction }) {
  const tr = useTr()
  const color = PLANET_COLORS[planet.id] ?? "#1F2937"
  const on = ix?.selection?.kind === "planet" && ix.selection.id === planet.id
  const faded = ix?.selection?.kind === "planet" && !on
  const text = (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={size} fontWeight="700" fill={color} opacity={faded ? 0.5 : 1} className="transition-opacity duration-300">
      {!ix && <title>{tr(`${planet.id}${planet.degreeLabel ? ` ${planet.degreeLabel}` : ""}${planet.retrograde ? " (retrograde)" : ""}`)}</title>}
      {tr(planet.abbr)}
      {planet.retrograde && planet.id !== "Rahu" && planet.id !== "Ketu" ? "ᴿ" : ""}
      {planet.degreeLabel ? (
        <tspan fontSize={Math.max(9, size * 0.72)} fontWeight="500" fill="#57534E">
          {tr(` ${planet.degreeLabel}`)}
        </tspan>
      ) : null}
    </text>
  )
  if (!ix) return text
  const w = size * (planet.degreeLabel ? 3.3 : 2.2)
  return (
    <g {...pressable(ix, { kind: "planet", id: planet.id }, on)} className="group cursor-pointer outline-none">
      <rect
        x={x - w / 2}
        y={y - size / 2 - 2.5}
        width={w}
        height={size + 4}
        rx="7"
        fill={on ? tint(color, 0.2) : "transparent"}
        stroke={on ? color : "transparent"}
        strokeWidth="1.5"
        className="transition-colors duration-200 group-hover:fill-white group-focus-visible:stroke-amber-700"
      />
      {text}
    </g>
  )
}
