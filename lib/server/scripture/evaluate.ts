import "server-only"
import { SCHOOL_IDS, schoolsIn } from "@/lib/scripture/catalog"
import { locate } from "@/lib/scripture/grounding"
import { ProviderError } from "../books/providers"
import { answerScripture, findPassages } from "./chat"
import { createScriptureModel } from "./llm"
import type { scriptureDeps } from "./knowledge"

/** One question of the benchmark. `verses`: any of these must be among the first results. `none`: the library cannot answer it. */
export type EvalQuestion = { id: string; topic: string; question: string; work?: string; verses?: string[]; none?: boolean; status?: string; schools?: string[]; checked?: string }

export async function evaluate(questions: EvalQuestion[], { model, ...deps }: ReturnType<typeof scriptureDeps>, answers: boolean) {
  if (answers && !model) throw new Error("No language model is set up.")
  const lines: string[] = []
  const count = { search: 0, first: 0, found: 0, refusals: 0, refused: 0, asked: 0, failed: 0, answered: 0, quotes: 0, exact: 0, mixed: 0 }
  for (const q of questions) {
    // On the site every question is asked to one scripture.
    const scope = { question: q.question, works: [q.work ?? "bhagavad-gita"], schools: [], languages: [] }
    if (q.verses) {
      const { hits, focus } = await findPassages(scope, null, deps)
      const places = focus.length ? focus.map((f) => [f.verse]) : hits.map((h) => h.verses)
      const at = places.findIndex((v) => v.some((x) => q.verses!.includes(x)))
      count.search++
      if (at === 0) count.first++
      if (at >= 0 && at < 10) count.found++
      lines.push(`${at >= 0 && at < 10 ? "ok  " : "MISS"} ${q.id} place ${at < 0 ? "-" : at + 1}: ${q.question}`)
    }
    if (!answers) continue
    // A model has one time limit for everything it does, as for one visitor: each question gets a new one.
    const answer = await answerScripture(scope, [], { ...deps, model: createScriptureModel()! }).catch((error) => {
      if (!(error instanceof ProviderError) || error.kind !== "down") throw error
      count.failed++
      lines.push(`none ${q.id} the AI service did not reply: ${error.message}`)
    })
    if (!answer) continue
    count.asked++
    if (q.none) {
      count.refusals++
      const refused = answer.status !== "answered"
      if (refused) count.refused++
      lines.push(`${refused ? "ok  " : "BAD "} ${q.id} should not be answered: ${answer.status}`)
    } else if (answer.status === "answered") count.answered++
    else lines.push(`none ${q.id} not answered: ${answer.status}`)
    for (const quote of answer.quotes) {
      count.quotes++
      const rows = await deps.store.at(quote.work, [quote.verse])
      if (rows.some((r) => r.edition === quote.from.edition && r.address === quote.address && r.school === quote.from.school && locate(quote.text, r.content, 1))) count.exact++
      else lines.push(`BAD  ${q.id} quotation not in the source: ${quote.from.edition} ${quote.address}`)
    }
    for (const part of answer.parts) {
      const behind = part.quotes.map((n) => answer.quotes.find((x) => x.n === n)!.from.school)
      if ((part.school && !behind.includes(part.school)) || schoolsIn(part.text).some((s) => !behind.includes(s))) {
        count.mixed++
        lines.push(`BAD  ${q.id} a school is named without its own words`)
      }
    }
    for (const s of q.schools ?? []) if (SCHOOL_IDS.includes(s as never) && !answer.parts.some((p) => p.school === s) && !answer.silent.includes(s as never)) lines.push(`note ${q.id} nothing said about ${s}`)
  }
  const share = (a: number, b: number) => (b ? `${a} of ${b} (${Math.round((100 * a) / b)}%)` : "not measured")
  const summary = [
    `Right verse among the first ten: ${share(count.found, count.search)}; first: ${share(count.first, count.search)}`,
    ...(answers ? [`No reply from the AI service: ${count.failed} (left out below)`, `Answered: ${share(count.answered, count.asked - count.refusals)}; refused when there is no answer: ${share(count.refused, count.refusals)}`, `Quotations identical to the source: ${share(count.exact, count.quotes)}; schools mixed: ${count.mixed}`] : []),
  ].join("\n")
  return { lines, summary, count }
}
