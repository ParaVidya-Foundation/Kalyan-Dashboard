"use client"

const at = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: +(260 + r * Math.cos(a)).toFixed(2), y: +(260 + r * Math.sin(a)).toFixed(2) }
}
const SIGNS = Array.from({ length: 12 }, (_, i) => `${String.fromCodePoint(0x2648 + i)}\uFE0E`)
/** Decoration, not a chart: the places mean nothing. */
const PLANETS = [
  { r: 168, deg: 30, size: 11, fill: "url(#qw-sun)", spin: "mid" },
  { r: 168, deg: 205, size: 7, fill: "#b45309", spin: "mid" },
  { r: 140, deg: 110, size: 8, fill: "#a8a29e", spin: "fast" },
  { r: 140, deg: 300, size: 5, fill: "#7c3aed", spin: "fast" },
] as const

/** A turning zodiac wheel around a quiz card that answers itself. Stands still for people who prefer less motion. */
export function QuizWheel({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 520 520" role="img" aria-label={label} className="mx-auto block h-auto w-full max-w-[32rem]">
      <defs>
        <radialGradient id="qw-glow"><stop offset="0" stopColor="#fde68a" stopOpacity=".75" /><stop offset="1" stopColor="#fde68a" stopOpacity="0" /></radialGradient>
        <linearGradient id="qw-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#facc15" /><stop offset="1" stopColor="#b45309" /></linearGradient>
        <radialGradient id="qw-sun"><stop offset="0" stopColor="#fef08a" /><stop offset="1" stopColor="#f59e0b" /></radialGradient>
        <filter id="qw-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#78350f" floodOpacity=".18" /></filter>
      </defs>

      <circle className="glow" cx="260" cy="260" r="255" fill="url(#qw-glow)" />

      <g className="slow">
        <circle cx="260" cy="260" r="240" fill="#fffdf5" stroke="url(#qw-gold)" strokeWidth="2" />
        <circle cx="260" cy="260" r="192" fill="#ffffff" stroke="#e7c86a" strokeWidth="1.25" />
        {SIGNS.map((sign, i) => {
          const [a, b, t] = [at(192, i * 30), at(240, i * 30), at(216, i * 30 + 15)]
          return (
            <g key={sign}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e7c86a" strokeWidth="1.25" />
              <text x={t.x} y={t.y} transform={`rotate(${i * 30 + 15} ${t.x} ${t.y})`} textAnchor="middle" dominantBaseline="central" fontSize="25" fill="#92400e">{sign}</text>
            </g>
          )
        })}
      </g>

      {[168, 140].map((r) => <circle key={r} cx="260" cy="260" r={r} fill="none" stroke="#e7e5e4" strokeWidth="1.25" strokeDasharray="3 7" />)}
      {PLANETS.map((p) => <g key={`${p.r}-${p.deg}`} className={p.spin}><circle cx={at(p.r, p.deg).x} cy={at(p.r, p.deg).y} r={p.size} fill={p.fill} /></g>)}

      <g className="card" filter="url(#qw-shadow)">
        <rect x="172" y="164" width="176" height="192" rx="20" fill="#ffffff" stroke="#f5e6b3" />
        <circle cx="200" cy="194" r="12" fill="#fef3c7" />
        <text x="200" y="195" textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="700" fill="#92400e">?</text>
        <rect x="222" y="184" width="100" height="7" rx="3.5" fill="#44403c" />
        <rect x="222" y="197" width="66" height="6" rx="3" fill="#d6d3d1" />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(188 ${224 + i * 36})`}>
            <rect width="144" height="28" rx="9" fill="#fafaf9" stroke="#e7e5e4" />
            <g className="answer" style={{ animationDelay: `${i * 1.6}s` }}><rect width="144" height="28" rx="9" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.5" /></g>
            <circle cx="17" cy="14" r="7" fill="#ffffff" stroke="#d6d3d1" strokeWidth="1.5" />
            <rect x="34" y="11" width={[82, 62, 92][i]} height="6" rx="3" fill="#a8a29e" />
            <g className="answer" style={{ animationDelay: `${i * 1.6}s` }}>
              <circle cx="17" cy="14" r="8" fill="#10b981" />
              <path className="tick" style={{ animationDelay: `${i * 1.6}s` }} d="M13 14.2l2.8 2.8 5-5.6" pathLength={1} fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        ))}
        <rect x="188" y="336" width="144" height="6" rx="3" fill="#f5f5f4" />
        <rect className="bar" x="188" y="336" width="144" height="6" rx="3" fill="url(#qw-gold)" />
      </g>

      <style jsx>{`
        .slow, .mid, .fast { transform-origin: 260px 260px; animation: qw-turn 90s linear infinite; }
        .mid { animation-duration: 26s; }
        .fast { animation-duration: 17s; animation-direction: reverse; }
        .glow { transform-origin: 260px 260px; animation: qw-breathe 6s ease-in-out infinite; }
        .card { animation: qw-float 6s ease-in-out infinite; }
        .answer { opacity: 0; animation: qw-answer 4.8s ease-in-out infinite both; }
        .tick { stroke-dasharray: 1; animation: qw-tick 4.8s ease-out infinite both; }
        .bar { transform-origin: 188px 339px; animation: qw-bar 4.8s cubic-bezier(0.65, 0, 0.35, 1) infinite; }
        @keyframes qw-turn { to { transform: rotate(360deg); } }
        @keyframes qw-breathe { 50% { transform: scale(0.93); opacity: 0.7; } }
        @keyframes qw-float { 50% { transform: translateY(-8px); } }
        @keyframes qw-answer { 0% { opacity: 0; } 6%, 28% { opacity: 1; } 34%, 100% { opacity: 0; } }
        @keyframes qw-tick { 0%, 4% { stroke-dashoffset: 1; } 12%, 100% { stroke-dashoffset: 0; } }
        @keyframes qw-bar { 0% { transform: scaleX(0.05); } 33% { transform: scaleX(0.35); } 66% { transform: scaleX(0.7); } 95%, 100% { transform: scaleX(1); } }
        @media (prefers-reduced-motion: reduce) {
          .slow, .mid, .fast, .glow, .card, .answer, .tick, .bar { animation: none; }
        }
      `}</style>
    </svg>
  )
}
