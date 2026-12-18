import type { Metadata } from "next"
import { AppealForm } from "@/components/connect/appeal"
import { Empty, Heading, Section, Unavailable } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import type { Standing } from "@/lib/connect/types"
import { T } from "@/lib/i18n"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Account standing", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"
const ANSWER = { open: "Being looked at", granted: "Accepted", refused: "Turned down" }

/** Works for a suspended account too: it is the one place that has to. */
export default async function AppealPage() {
  const s = await tryUser<Standing | null>("connect_standing").catch(() => null)
  const limited = s && (s.suspended || s.restricted)
  return (
    <div className={MAIN}>
      <Heading title="Account standing" />
      {!s ? (
        <Unavailable />
      ) : (
        <div className="max-w-3xl space-y-6">
          {limited ? (
            <Section title={s.suspended ? "Your account is suspended" : "Your professional profile is restricted"}>
              <p className="text-stone-800">{s.suspended ? <T>{"You can't use the parts of KALYAN that need an account."}</T> : <T>{"Nobody else can see your profile, and you can't submit work, connect or join projects. Everything else works as before."}</T>}</p>
              {s.reason && <><h3 className="mt-5 text-sm font-semibold text-stone-900"><T>The reason we gave</T></h3><p className="mt-1 whitespace-pre-line break-words text-stone-800">{s.reason}</p></>}
            </Section>
          ) : (
            <Empty title="Your account is in good standing" />
          )}
          {limited && !s.appeals.some((a) => a.status === "open") && <Section title="Ask us to look again"><AppealForm /></Section>}
          {s.appeals.length > 0 && (
            <Section title="Your appeals">
              <ul className="divide-y divide-stone-200">{s.appeals.map((a, i) => <li key={i} className="space-y-1 py-4 first:pt-0"><p className="text-sm font-semibold text-stone-900"><T>{ANSWER[a.status]}</T></p><p className="whitespace-pre-line break-words text-sm text-stone-700">{a.message}</p>{a.note && <p className="whitespace-pre-line break-words rounded-xl bg-stone-50 p-3 text-sm text-stone-900">{a.note}</p>}</li>)}</ul>
            </Section>
          )}
        </div>
      )}
    </div>
  )
}
