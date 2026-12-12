import { cn } from "@/lib/utils"

const GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"]
// Rounded so the server's and the browser's markup are identical.
const at = (angle: number, r: number) => {
  const a = ((angle - 90) * Math.PI) / 180
  return [(200 + r * Math.cos(a)).toFixed(2), (200 + r * Math.sin(a)).toFixed(2)] as const
}

/**
 * The twelve signs, with the 27 nakshatras marked on the outer ring. Signs light up as onboarding
 * progresses; once the chart is known, `marked` lights the person's real Lagna and Moon signs.
 */
export function ZodiacWheel({ progress, marked, className }: { progress: number; marked?: number[]; className?: string }) {
  const lit = Math.round(progress * 12)
  return (
    <svg viewBox="0 0 400 400" aria-hidden className={cn("text-[#e9c46a]", className)}>
      <circle cx="200" cy="200" r="192" fill="none" stroke="currentColor" strokeOpacity=".25" />
      <circle
        cx="200" cy="200" r="192" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" pathLength="1"
        strokeDasharray="1" strokeDashoffset={1 - progress} transform="rotate(-90 200 200)"
        className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
      />
      <g className="origin-center motion-safe:animate-[spin_240s_linear_infinite]">
        {Array.from({ length: 27 }, (_, i) => {
          const [x1, y1] = at((i * 360) / 27, 176)
          const [x2, y2] = at((i * 360) / 27, 184)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeOpacity=".5" />
        })}
        <circle cx="200" cy="200" r="168" fill="none" stroke="currentColor" strokeOpacity=".35" />
        <circle cx="200" cy="200" r="116" fill="none" stroke="currentColor" strokeOpacity=".35" />
        {GLYPHS.map((glyph, i) => {
          const on = marked ? marked.includes(i) : i < lit
          const [x1, y1] = at(i * 30, 116)
          const [x2, y2] = at(i * 30, 168)
          const [gx, gy] = at(i * 30 + 15, 142)
          return (
            <g key={glyph}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeOpacity=".35" />
              {marked && on && <circle cx={gx} cy={gy} r="21" fill="currentColor" fillOpacity=".18" stroke="currentColor" />}
              <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontSize="23" fill={on ? "#fff3cf" : "currentColor"} fillOpacity={on ? 1 : 0.38} className="transition-[fill-opacity] duration-700 motion-reduce:transition-none">
                {glyph + "\uFE0E"}
              </text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
