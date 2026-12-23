/** 404: two constellations, and between them a chart wheel whose planet has left its place. Plain SVG and CSS; only transform and opacity move. */
const TICKS = Array.from({ length: 12 }, (_, i) => i * 30)
/** The points of a "4"; the second one is a little different, as stars would be. */
const FOURS = [
  { line: "M58 214L152 58V304", bar: "M58 214H204", stars: [[152, 58, 7], [58, 214, 6], [152, 214, 4.5], [204, 214, 4], [152, 304, 6]] },
  { line: "M438 212L536 62L530 302", bar: "M438 212L586 216", stars: [[536, 62, 6], [438, 212, 7], [532, 214, 4.5], [586, 216, 4.5], [530, 302, 5.5]] },
]
const DUST = [[24, 96, 2], [96, 28, 1.6], [232, 24, 2.2], [262, 326, 1.8], [96, 326, 2], [404, 318, 2.2], [470, 24, 1.6], [612, 118, 2.2], [624, 286, 1.6], [16, 268, 1.5]]

const CSS = `
.lp * { transform-box: view-box; }
.lp-planet { transition: transform .9s cubic-bezier(.22,1,.36,1); }
.lp-trail { transition: opacity .4s; }
[data-not-found]:has([data-way-home]:is(:hover,:focus-visible)) .lp-planet { transform: translate(-51px,75px); }
[data-not-found]:has([data-way-home]:is(:hover,:focus-visible)) .lp-trail { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .lp-line { stroke-dasharray: 1; animation: lp-draw 1.1s cubic-bezier(.65,0,.35,1) backwards; }
  .lp-star { transform-box: fill-box; transform-origin: center; animation: lp-star .5s cubic-bezier(.22,1,.36,1) backwards; }
  .lp-wheel { transform-origin: 322px 184px; animation: lp-turn 160s linear infinite; }
  .lp-drift { animation: lp-drift 7s ease-in-out infinite alternate; }
  .lp-dust { animation: lp-dust 4.5s ease-in-out infinite alternate; }
}
@media (prefers-reduced-motion: reduce) { .lp-planet, .lp-trail { transition: none; } }
@keyframes lp-draw { from { stroke-dashoffset: 1; } }
@keyframes lp-star { from { opacity: 0; transform: scale(0); } }
@keyframes lp-turn { to { transform: rotate(360deg); } }
@keyframes lp-drift { from { transform: translate(-2px,4px); } to { transform: translate(4px,-4px); } }
@keyframes lp-dust { from { opacity: .25; } to { opacity: .9; } }
`

export function LostPlanet({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 352" aria-hidden className={`lp ${className ?? ""}`} fill="none">
      <style>{CSS}</style>
      {DUST.map(([x, y, r], i) => <circle key={i} className="lp-dust" style={{ animationDelay: `${-i * 0.9}s` }} cx={x} cy={y} r={r} fill="#d97706" />)}

      {FOURS.map((f, n) => (
        <g key={n}>
          <g stroke="#312e81" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path className="lp-line" pathLength={1} d={f.line} style={{ animationDelay: `${n * 0.25}s` }} />
            <path className="lp-line" pathLength={1} d={f.bar} style={{ animationDelay: `${0.35 + n * 0.25}s` }} />
          </g>
          {f.stars.map(([x, y, r], i) => (
            <g key={i} className="lp-star" style={{ animationDelay: `${n * 0.25 + i * 0.12}s` }}>
              <circle cx={x} cy={y} r={r * 2.2} fill="#fde68a" opacity=".55" />
              <circle cx={x} cy={y} r={r} fill={i === 0 ? "#d97706" : "#312e81"} />
            </g>
          ))}
        </g>
      ))}

      {/* The wheel: twelve houses around a North Indian chart. */}
      <circle cx="322" cy="184" r="106" fill="#fffdf6" stroke="#312e81" strokeWidth="2.5" />
      <g className="lp-wheel" stroke="#312e81" strokeLinecap="round">
        {TICKS.map((a) => <path key={a} d="M322 78v14" strokeWidth={a % 90 ? 1.5 : 3} transform={`rotate(${a} 322 184)`} />)}
      </g>
      <circle cx="322" cy="184" r="78" stroke="#b45309" strokeOpacity=".45" strokeWidth="1.5" />
      <g stroke="#d97706" strokeWidth="2" strokeLinejoin="round">
        <path d="M280 142h84v84h-84z" />
        <path d="M280 142l84 84M364 142l-84 84M322 142l42 42-42 42-42-42z" strokeOpacity=".75" strokeWidth="1.5" />
      </g>

      {/* Its empty place on the orbit, the way it went, and the planet. */}
      <circle cx="381" cy="133" r="11" fill="#fffdf6" stroke="#b45309" strokeWidth="1.5" strokeDasharray="3 4" />
      <path className="lp-trail" d="M388 121Q401 82 422 68" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="1 6" />
      <g className="lp-planet">
        <g className="lp-drift">
          <circle cx="432" cy="58" r="13" fill="#f59e0b" />
          <path d="M423 50a13 13 0 0 0 1 18a13 13 0 0 0 16-1a16 16 0 0 1-17-17z" fill="#b45309" fillOpacity=".55" />
          <ellipse cx="432" cy="58" rx="22" ry="6" stroke="#312e81" strokeWidth="2" transform="rotate(-22 432 58)" strokeDasharray="44 14 50" />
        </g>
      </g>
    </svg>
  )
}
