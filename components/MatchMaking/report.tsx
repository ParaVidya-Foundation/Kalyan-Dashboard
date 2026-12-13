import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft, CheckCircle2, CircleAlert, Heart, Info } from "lucide-react"
import type { MatchResponse } from "@/lib/api"
import type { Compatibility, DoshaException, Finding, PersonReading, PlanetReading } from "@/lib/astro/compatibility"
import { signGlyph } from "@/lib/format-birth"
import { cn } from "@/lib/utils"

/** The compatibility report. Every figure and sentence comes from the match API; nothing is worked out here. */
type Pair = { boy: string; girl: string }

const GLASS = "rounded-[28px] border border-white/90 bg-gradient-to-br from-white/75 via-white/50 to-white/65 shadow-[inset_0_1px_0_#fff,0_24px_60px_-34px_rgba(150,80,20,0.45)] backdrop-blur-xl"
const INNER = "rounded-2xl border border-white/90 bg-white/60"

export function MatchReport({ result }: { result: MatchResponse }) {
  const { boy, girl, match, analysis: a, settings } = result
  const names = { boy: boy.name, girl: girl.name }
  return (
    <article className="@container relative isolate mx-auto w-full max-w-4xl space-y-6 font-inter text-stone-900">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -inset-y-10 sm:-inset-x-6 -z-10 bg-[radial-gradient(40rem_26rem_at_15%_4%,rgba(255,205,170,0.5),transparent_70%),radial-gradient(36rem_30rem_at_95%_22%,rgba(255,232,150,0.45),transparent_70%),radial-gradient(40rem_40rem_at_10%_60%,rgba(255,225,200,0.4),transparent_70%),radial-gradient(40rem_40rem_at_95%_88%,rgba(255,236,180,0.4),transparent_70%)]" />
      <Link href="/match-making" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-stone-700 outline-none hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Match another pair
      </Link>
      <Hero result={result} />
      <CheckTable result={result} />
      {a && <AtAGlance a={a} result={result} names={names} />}
      <GunaMilan result={result} />
      {a && (
        <>
          <Doshas a={a} result={result} names={names} />
          <SideBySide title="Seventh house" intro="The house of marriage and its lord." names={names} render={(who) => <Seventh r={a[who].seventh} />} />
          <SideBySide title="Venus" intro="Love, affection and harmony." names={names} render={(who) => <Planet r={a[who].venus} />} />
          <SideBySide title="Jupiter" intro="Wisdom, goodwill and protection of the marriage." names={names} render={(who) => <Planet r={a[who].jupiter} />} />
          <SideBySide title="Navamsha (D9)" intro="The divisional chart read for marriage." names={names} render={(who) => <Navamsha r={a[who].navamsha} />}>
            <div className="mt-5 border-t border-stone-900/10 pt-4">
              <h3 className="mb-2 text-sm font-semibold">Between the two Navamshas</h3>
              <Findings items={a.navamsha} />
            </div>
          </SideBySide>
          <Section title="How the charts meet" intro="Each person's planets placed over the other's chart, by sign.">
            <Findings items={a.mutual} />
          </Section>
        </>
      )}
      <footer className="space-y-2 px-2 text-[13px] leading-relaxed text-stone-600">
        {settings?.warnings.map((w) => (
          <p key={w.name + w.message}>
            <b className="font-medium text-stone-800">{w.name}:</b> {w.message}
          </p>
        ))}
        {settings && (
          <p>
            Calculated with the {settings.ayanamsa} ayanamsa, the {settings.node} node and whole-sign houses.
          </p>
        )}
        <p>
          The score and its verdict come only from the {match.max} points of Guna Milan. The other sections are read beside it and never change it. “Common practice” marks a rule we haven&apos;t checked in a classical text. Compatibility readings are traditional guidance, not a prediction or professional advice.
        </p>
      </footer>
    </article>
  )
}

function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <section className={cn(GLASS, "p-5 @xl:p-7")}>
      <h2 className="font-playfair text-2xl leading-tight">{title}</h2>
      {intro && <p className="mt-1 text-sm text-stone-600">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function Hero({ result: { boy, girl, match } }: { result: MatchResponse }) {
  const R = 52
  const C = 2 * Math.PI * R
  const ring = match.total >= 25 ? "text-emerald-600" : match.total >= 18 ? "text-amber-500" : "text-rose-500"
  return (
    <header className={cn(GLASS, "px-5 py-7 text-center @xl:px-8")}>
      <h1 className="sr-only">
        Compatibility of {boy.name} and {girl.name}
      </h1>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Who p={boy} />
        <Heart aria-hidden className="h-7 w-7 fill-rose-500 text-rose-500" />
        <Who p={girl} />
      </div>
      <div className="relative mx-auto mt-7 h-40 w-40">
        <svg viewBox="0 0 120 120" aria-hidden className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" className="stroke-stone-900/10" />
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(C * match.total) / match.max} ${C}`} className={cn("stroke-current", ring)} />
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-playfair text-5xl leading-none tabular-nums">{match.total}</span>
          <span className="mt-1 text-sm text-stone-600">out of {match.max}</span>
        </p>
      </div>
      <p className="mt-4 text-lg font-semibold">{match.verdict}</p>
      <p className="text-sm text-stone-600">Guna Milan score · {Math.round((match.total / match.max) * 100)}%</p>
    </header>
  )
}

const Who = ({ p }: { p: MatchResponse["boy"] }) => (
  <div className="min-w-0">
    <span aria-hidden className="text-2xl text-amber-800">
      {signGlyph(p.moonSign)}
    </span>
    <p className="break-words font-playfair text-xl leading-tight @xl:text-2xl">{p.name}</p>
    <p className="mt-1 text-[13px] leading-snug text-stone-600">
      {p.moonSign} Moon · {p.nakshatra} {p.pada}
      <br />
      {p.ascendant} Lagna
    </p>
  </div>
)

const TONE = {
  good: { Icon: CheckCircle2, color: "text-emerald-700", label: "Supports" },
  hard: { Icon: CircleAlert, color: "text-rose-600", label: "Needs care" },
  note: { Icon: Info, color: "text-stone-500", label: "Note" },
} as const

function Findings({ items, empty }: { items: readonly (Finding & { who?: string })[]; empty?: string }) {
  if (!items.length) return empty ? <p className="text-sm text-stone-600">{empty}</p> : null
  return (
    <ul className="space-y-3">
      {items.map((f) => {
        const { Icon, color, label } = TONE[f.tone]
        return (
          <li key={(f.who ?? "") + f.id + f.text} className="flex gap-2.5 text-sm leading-relaxed">
            <Icon role="img" aria-label={label} className={cn("mt-[3px] h-4 w-4 shrink-0", color)} />
            <p className="min-w-0">
              {f.who && <b className="font-semibold">{f.who}: </b>}
              {f.text} <Source source={f.source} />
            </p>
          </li>
        )
      })}
    </ul>
  )
}

const Source = ({ source }: { source: string | null }) => <span className="text-xs text-stone-500">{source ?? "Common practice"}</span>

/** The report's main points: rules found in a text first, then the rest. */
function AtAGlance({ a, result, names }: { a: Compatibility; result: MatchResponse; names: Pair }) {
  const of = (who: "boy" | "girl") => [...a[who].seventh.findings, ...a[who].venus.findings, ...a[who].jupiter.findings, ...a[who].navamsha.findings].map((f) => ({ ...f, who: names[who] }))
  // Only the two weightiest kootas, when they are won or lost outright.
  const kootas = result.match.kootas.filter((k) => k.name === "Nadi" || k.name === "Bhakoot").map((k): Finding => ({ id: k.name, tone: k.score ? "good" : "hard", text: `${k.name} scores ${k.score} of ${k.max}: ${k.description.toLowerCase()}.`, source: "Guna Milan" }))
  const all: (Finding & { who?: string })[] = [...kootas, ...a.manglik, ...of("boy"), ...of("girl"), ...a.navamsha, ...a.mutual]
  const pick = (tone: Finding["tone"]) => all.filter((f) => f.tone === tone).sort((x, y) => Number(!x.source) - Number(!y.source))
  const column = (title: string, tone: "good" | "hard", empty: string) => {
    const items = pick(tone)
    return (
      <div className={cn(INNER, "p-4 @xl:p-5")}>
        <h3 className="mb-3 font-semibold">{title}</h3>
        <Findings items={items.slice(0, 5)} empty={empty} />
        {items.length > 5 && (
          <details className="group mt-3">
            <summary className="cursor-pointer rounded text-sm font-medium text-stone-700 outline-none hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500">
              <span className="group-open:hidden">Show {items.length - 5} more</span>
              <span className="hidden group-open:inline">Show fewer</span>
            </summary>
            <div className="mt-3">
              <Findings items={items.slice(5)} />
            </div>
          </details>
        )}
      </div>
    )
  }
  return (
    <Section title="At a glance">
      <div className="grid items-start gap-4 @2xl:grid-cols-2">
        {column("Strengths", "good", "No particular strengths were found by these rules.")}
        {column("Needs care", "hard", "No particular challenges were found by these rules.")}
      </div>
    </Section>
  )
}

function GunaMilan({ result: { match, boy, girl } }: { result: MatchResponse }) {
  return (
    <Section title="Guna Milan" intro="The eight kootas, from the two Moon positions.">
      <ul className="space-y-4">
        {match.kootas.map((k) => {
          const r = k.score / k.max
          return (
            <li key={k.name}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm">
                  <b className="text-[15px] font-semibold">{k.name}</b> <span className="text-stone-600">{k.description}</span>
                </p>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {k.score} <span className="font-normal text-stone-500">/ {k.max}</span>
                </p>
              </div>
              <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-900/10">
                <div className={cn("h-full rounded-full", r >= 0.75 ? "bg-emerald-600" : r > 0 ? "bg-amber-500" : "")} style={{ width: `${r * 100}%` }} />
              </div>
              <p className="mt-1 text-[13px] text-stone-600">
                {boy.name}: {k.boy} · {girl.name}: {k.girl}
              </p>
            </li>
          )
        })}
      </ul>
      {!!match.notes?.length && (
        <div className="mt-5 space-y-1 border-t border-stone-900/10 pt-4 text-[13px] leading-relaxed text-stone-600">
          {match.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}
    </Section>
  )
}

function Doshas({ a, result, names }: { a: Compatibility; result: MatchResponse; names: Pair }) {
  return (
    <Section title="Doshas" intro="What is present, and which exceptions apply.">
      <div className="space-y-4">
        <div className={cn(INNER, "p-4 @xl:p-5")}>
          <h3 className="mb-3 font-semibold">Mangal dosha</h3>
          <Findings items={a.manglik} />
          <div className="mt-4 grid gap-4 border-t border-stone-900/10 pt-4 @xl:grid-cols-2">
            {(["boy", "girl"] as const).map((who) => {
              const m = a[who].manglik
              return (
                <div key={who} className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {names[who]}
                    <Badge bad={m.bphs}>{m.present ? "Present" : "Absent"}</Badge>
                  </p>
                  <p className="mb-2 mt-1 text-[13px] text-stone-600">
                    Mars in {m.marsSign}, house {m.marsHouse}
                    {m.from.length > 0 && `. Counted from the ${m.from.join(", ")}`}
                  </p>
                  <Findings items={m.findings} />
                </div>
              )
            })}
          </div>
          {(["boy", "girl"] as const).some((w) => !a[w].manglik.present && a[w].manglik.from.length) && <p className="mt-3 text-[13px] text-stone-600">A position counted from Venus alone isn&apos;t treated as the dosha here.</p>}
        </div>
        <div className="grid items-start gap-4 @xl:grid-cols-2">
          <Dosha title="Nadi dosha" present={a.nadi.present} about={a.nadi.present ? `Both share the same Nadi (${result.match.kootas.find((k) => k.name === "Nadi")?.boy}).` : "The two Nadis differ."} exceptions={a.nadi.exceptions} />
          <Dosha title="Bhakoot dosha" present={a.bhakoot.present} about={a.bhakoot.present ? `The Moon signs are in a ${a.bhakoot.pair} relationship.` : "The Moon signs sit well together."} exceptions={a.bhakoot.exceptions} />
        </div>
      </div>
    </Section>
  )
}

const Badge = ({ bad, children }: { bad: boolean; children: ReactNode }) => (
  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", bad ? "border-rose-200 bg-rose-50 text-rose-800" : "border-stone-200 bg-white/80 text-stone-700")}>{children}</span>
)

function Dosha({ title, present, about, exceptions }: { title: string; present: boolean; about: string; exceptions: DoshaException[] }) {
  return (
    <div className={cn(INNER, "p-4 @xl:p-5")}>
      <h3 className="flex items-center gap-2 font-semibold">
        {title}
        <Badge bad={present}>{present ? "Present" : "Absent"}</Badge>
      </h3>
      <p className="mt-2 text-sm">{about}</p>
      {exceptions.length > 0 && (
        <>
          <p className="mb-1.5 mt-3 text-[13px] font-medium text-stone-700">Exceptions</p>
          <ul className="space-y-1.5 text-sm">
            {exceptions.map((e) => (
              <li key={e.text}>
                {e.text}: <b className="font-semibold">{e.applies ? "applies" : "doesn't apply"}</b>. <Source source={e.source} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-stone-600">An exception doesn&apos;t add points to the score; traditions differ on that.</p>
        </>
      )}
    </div>
  )
}

function SideBySide({ title, intro, names, render, children }: { title: string; intro: string; names: Pair; render: (who: "boy" | "girl") => ReactNode; children?: ReactNode }) {
  return (
    <Section title={title} intro={intro}>
      <div className="grid items-start gap-4 @2xl:grid-cols-2">
        {(["boy", "girl"] as const).map((who) => (
          <div key={who} className={cn(INNER, "min-w-0 p-4 @xl:p-5")}>
            <h3 className="mb-3 font-semibold">{names[who]}</h3>
            {render(who)}
          </div>
        ))}
      </div>
      {children}
    </Section>
  )
}

function Facts({ rows }: { rows: (readonly [string, string])[] }) {
  return (
    <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-b border-stone-900/10 pb-4 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-stone-600">{k}</dt>
          <dd className="min-w-0 text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const DIGNITY = { exalted: "exalted", debilitated: "debilitated", moolatrikona: "moolatrikona", own: "own sign", friend: "friendly sign", neutral: "neutral sign", enemy: "enemy's sign" } as const
const orNone = (xs: readonly string[]) => xs.join(", ") || "None"
const place = (r: PlanetReading) => [`${r.sign}, house ${r.house}`, DIGNITY[r.dignity], r.combust && "combust", r.retrograde && "retrograde"].filter(Boolean).join(" · ")
const NONE = "No particular rule applies."

const Seventh = ({ r }: { r: PersonReading["seventh"] }) => (
  <>
    <Facts
      rows={[
        ["Sign", r.sign],
        ["Planets in it", orNone(r.occupants)],
        ["Aspected by", orNone(r.aspectedBy)],
        ["Lord", r.lord],
        ["Lord's place", place(r.lordReading)],
        ["Lord with", orNone(r.lordReading.with)],
      ]}
    />
    <Findings items={r.findings} empty={NONE} />
  </>
)

const Planet = ({ r }: { r: PlanetReading }) => (
  <>
    <Facts
      rows={[
        ["Place", place(r)],
        ["With", orNone(r.with)],
        ["Aspected by", orNone(r.aspectedBy)],
        ["Navamsha", `${r.navamsha.sign} · ${DIGNITY[r.navamsha.dignity]}`],
      ]}
    />
    <Findings items={r.findings} empty={NONE} />
  </>
)

const Navamsha = ({ r }: { r: PersonReading["navamsha"] }) => (
  <>
    <Facts
      rows={[
        ["Lagna", r.lagna],
        ["7th house", r.seventhSign],
        ["Planets in it", orNone(r.occupants)],
        ["7th lord", `${r.seventhLord} in ${r.seventhLordSign}`],
      ]}
    />
    <Findings items={r.findings} empty={NONE} />
  </>
)

const RESULT = { Good: "text-green-700", Neutral: "text-stone-500", Bad: "text-red-600" } as const

/** Every check in one table: what it looks at on the left, its result and the facts behind it on the right. */
function CheckTable({ result }: { result: MatchResponse }) {
  const { checks, boy, girl } = result
  if (!checks) return null
  // "male / female" unless that would be wrong for this pair.
  const [m, f] = boy.gender === "male" && girl.gender === "female" ? ["male", "female"] : [boy.name, girl.name]
  const count = (r: keyof typeof RESULT) => checks.filter((c) => c.result === r).length
  const readings = checks.filter((c) => c.reading)
  return (
    <section aria-labelledby="checks-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-1">
        <h2 id="checks-title" className="font-playfair text-2xl leading-tight">
          Full compatibility table
        </h2>
        <p className="text-sm font-medium">
          <span className={RESULT.Good}>{count("Good")} good</span> · <span className="text-stone-600">{count("Neutral")} neutral</span> · <span className={RESULT.Bad}>{count("Bad")} bad</span>
        </p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-300/80 bg-white shadow-[0_24px_60px_-34px_rgba(150,80,20,0.45)]">
        <table className="w-full table-fixed border-collapse text-left align-top">
          <thead className="bg-[#212529] text-white">
            <tr>
              <th scope="col" className="w-[46%] px-3 py-3 text-base font-bold @xl:w-1/2 @xl:px-4">
                Name
              </th>
              <th scope="col" className="border-l border-white/15 px-3 py-3 text-base font-bold @xl:px-4">
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.id} className="border-t border-stone-200 odd:bg-stone-100">
                <th scope="row" className="px-3 py-3 align-top font-normal @xl:px-4">
                  <span className="block text-pretty text-[17px] font-bold leading-snug @xl:text-[21px]">{c.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-stone-800 @xl:text-[15px]">{c.about}</span>
                </th>
                <td className="break-words border-l border-stone-200 px-3 py-3 align-top @xl:px-4">
                  <span className={cn("block text-[17px] font-bold leading-snug @xl:text-[21px]", RESULT[c.result])}>{c.result}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-stone-600 @xl:text-sm">{c.info}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-stone-600 @xl:text-sm">
                    [{m}: {c.boy}, {f}: {c.girl}]
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="mt-3 px-1 text-[13px] leading-relaxed text-stone-600">
        <summary className="w-fit cursor-pointer rounded font-medium text-stone-800 outline-none focus-visible:ring-2 focus-visible:ring-amber-500">About this table</summary>
        <p className="mt-2">
          These are the checks of{" "}
          <a href="https://vedastro.org/MatchChecker.html" target="_blank" rel="noreferrer" className="underline underline-offset-2">
            VedAstro
          </a>{" "}
          (MIT licence), after B.V. Raman, worked out from the two charts here. They follow South Indian rules, so a row can differ from the 36-point Guna Milan score.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {readings.map((c) => (
            <li key={c.id}>
              {c.name}: {c.reading}.
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}
