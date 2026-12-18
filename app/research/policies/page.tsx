import type { Metadata } from "next"
import { Heading, Unavailable, When } from "@/components/research/library/kit"
import { Markdown } from "@/components/research/library/markdown"
import { LINK, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import type { Policies } from "@/lib/research/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = { title: "Editorial policies", description: "How papers are submitted, reviewed, corrected and removed.", alternates: { canonical: "/research/policies" } }
export const dynamic = "force-dynamic"

export default async function PoliciesPage() {
  const data = await tryUser<Policies>("research_policy_list")
  return (
    <div className={MAIN}>
      <Heading title="Editorial policies"><T>How papers are submitted, reviewed, corrected and removed.</T></Heading>
      {!data ? (
        <Unavailable />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="Policies"><ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm lg:sticky lg:top-24 lg:flex-col">{data.policies.map((p) => <li key={p.slug}><a href={`#${p.slug}`} className={LINK}>{p.title}</a></li>)}</ul></nav>
          <div className="max-w-prose space-y-12">
            {data.policies.map((p) => (
              <section key={p.slug} id={p.slug} className="scroll-mt-24">
                <h2 className="mb-3 font-playfair text-2xl font-semibold text-stone-900">{p.title}</h2>
                {p.slug === "peer-review" && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-950"><T v={{ n: data.minReviewers }}>{"At present a paper needs at least {n} independent reports to be called peer reviewed."}</T></p>}
                <Markdown trusted>{p.body}</Markdown>
                <p className="mt-4 text-xs text-stone-600"><T>Last changed</T> <When at={p.updatedAt} /></p>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
