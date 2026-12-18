import type { ComponentType, ReactNode, SVGProps } from "react"

/**
 * Line icons for astrology ideas that general icon sets have no picture for.
 * Drawn on the same 24-unit grid and stroke as lucide, so the two sit side by side.
 */
export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>

const icon = (body: ReactNode): IconComponent => {
  return function Icon(props: SVGProps<SVGSVGElement>) {
    return (
    <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      {body}
    </svg>
    )
  }
}

/** `n` points on a circle around the centre, the first at the top. */
const around = (n: number, r: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2
    return [Number((12 + r * Math.cos(a)).toFixed(2)), Number((12 + r * Math.sin(a)).toFixed(2))]
  })

const dots = (points: [number, number][], r: number) => points.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="currentColor" stroke="none" />)

/** The North Indian birth chart. */
export const KundliIcon = icon(<><rect x="3" y="3" width="18" height="18" rx="1.5" /><path d="m3 3 18 18M21 3 3 21M12 3l9 9-9 9-9-9Z" strokeWidth={1.4} /></>)

/** The birth chart with the rising house filled: a report on the twelve houses. */
export const HousesIcon = icon(<><rect x="3" y="3" width="18" height="18" rx="1.5" /><path d="m12 3 4.5 4.5L12 12 7.5 7.5Z" fill="currentColor" /><path d="m3 12 9 9 9-9M3 12l4.5-4.5M21 12l-4.5-4.5" strokeWidth={1.6} /></>)

/** Three planets on a circle looking at one another. */
export const AspectsIcon = icon(<><circle cx="12" cy="12" r="9" strokeWidth={1.4} /><path d="M12 3 19.8 16.5H4.2Z" strokeWidth={1.4} />{dots(around(3, 9), 2.2)}</>)

/** The Moon inside a ring of nine: nine planets share the cycle, which starts from the Moon's nakshatra. */
export const VimshottariIcon = icon(<>{dots(around(9, 9.6), 1.35)}<path d="M15.6 13.4A4.6 4.6 0 1 1 10.6 7.4a3.7 3.7 0 0 0 5 6Z" /></>)

/** The twelve-part zodiac wheel: periods that belong to signs. */
export const ZodiacWheelIcon = icon(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d={around(12, 4).map(([x, y], i) => `M${x} ${y}L${around(12, 9)[i].join(" ")}`).join("")} strokeWidth={1.3} /></>)

/** A lotus of eight petals, one for each yogini. */
export const YoginiIcon = icon(<>{Array.from({ length: 8 }, (_, i) => <path key={i} d="M12 9.4C9.9 7.4 10.2 4.4 12 2.4c1.8 2 2.1 5 0 7Z" strokeWidth={1.5} transform={`rotate(${i * 45} 12 12)`} />)}<circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" /></>)

/** The Sun coming back to where it stood at birth. */
export const SolarReturnIcon = icon(<><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" /><path d="M20.5 9.2A9 9 0 1 0 21 12" /><path d="M21.4 4.6v4.8h-4.8" /></>)

/** Six points: the six sources of strength. */
export const ShadbalaIcon = icon(<><path d={`M${around(6, 9).map((p) => p.join(" ")).join("L")}Z`} /><path d="M12 6.5 16 10l-.6 4.2L12 17l-4.6-2.4.8-4.8Z" fill="currentColor" fillOpacity={0.25} strokeWidth={1.4} /></>)

/** Eight points around a planet's place: bindus. */
export const BinduIcon = icon(<>{dots([[5, 5], [12, 5], [19, 5], [5, 12], [19, 12], [5, 19], [12, 19], [19, 19]], 1.9)}<circle cx="12" cy="12" r="2.2" strokeWidth={1.6} /></>)

/** Seven cells in one figure: the seven vargas weighed together. */
export const SaptavargaIcon = icon(<>{[[12, 12] as [number, number], ...around(6, 7.2)].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.7} strokeWidth={1.6} fill={i ? "none" : "currentColor"} />)}</>)

/** A planet moving along its path over the horizon. */
export const TransitIcon = icon(<><path d="M3 17a9 9 0 0 1 12.2-8.4" strokeDasharray="0.1 3.2" /><circle cx="17.6" cy="10.2" r="3" fill="currentColor" stroke="none" /><path d="M2.5 20.5h19" /><path d="M12 17a3 3 0 0 0-6 0" strokeWidth={1.6} /></>)
