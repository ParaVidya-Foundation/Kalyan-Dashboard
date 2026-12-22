"use client"

import type { ReactNode } from "react"
import { useTr } from "@/lib/i18n"
import { LinkRow } from "./account"
import { Group, PageTitle, Row } from "./kit"

const QUESTIONS = [
  ["Who can see my birth details?", "Only you, until you share a part of them under Privacy. You can take it back there at any time."],
  ["Why do my charts look different from another app?", "Apps differ in ayanamsa, Rahu/Ketu and the length of the dasha year. Compare these three under Preferences first."],
  ["I signed a device out, but it still looks signed in. Why?", "A device notices within an hour, or as soon as it asks for a new sign-in."],
  ["What happens when I delete my account?", "Your account, photo, birth details and saved charts are deleted for good. Kundlis kept only in your browser stay there until you clear them."],
] as const

export function HelpSettings({ accepted }: { accepted: ReactNode }) {
  const tr = useTr()
  return (
    <>
      <PageTitle title="Help and legal">Answers, a way to reach us, and the rules we both agreed to.</PageTitle>
      <Group title="Common questions">
        {QUESTIONS.map(([q, a]) => (
          <details key={q} className="group">
            <summary className="flex min-h-14 cursor-pointer items-center px-4 py-3 text-sm font-medium text-stone-950 outline-none hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 sm:px-6">{tr(q)}</summary>
            <p className="max-w-prose px-4 pb-4 text-sm leading-relaxed text-stone-700 sm:px-6">{tr(a)}</p>
          </details>
        ))}
      </Group>
      <Group title="Support">
        <LinkRow href="/contact" label="Contact us" desc="Write to us about a problem or a question." />
      </Group>
      <Group title="Legal">
        <LinkRow href="/privacy" label="Privacy Policy" />
        <LinkRow href="/terms" label="Terms" />
        {accepted && <Row label="Terms you accepted" desc={accepted} />}
      </Group>
    </>
  )
}
