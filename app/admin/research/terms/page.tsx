import { Heading, Section } from "@/components/research/library/kit"
import { TermForm } from "@/components/research/desk/lists"
import type { Settings } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function TermsPage() {
  const s = await asUser<Settings>("research_settings_read")
  return (
    <>
      <Heading title="Subjects and tags">Terms that are no longer in use stay on papers that have them, but can&apos;t be chosen any more.</Heading>
      {([["category", "Subjects", s.categories], ["tag", "Tags", s.tags]] as const).map(([kind, title, terms]) => (
        <Section key={kind} title={title}>
          <ul className="divide-y divide-stone-200">{terms.map((t) => <li key={t.slug}><TermForm kind={kind} term={t} /></li>)}</ul>
          <div className="mt-4 rounded-xl bg-stone-50 px-4"><TermForm kind={kind} /></div>
        </Section>
      ))}
    </>
  )
}
