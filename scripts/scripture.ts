/**
 * Scripture AI from a terminal: `pnpm scripture <command>` (reads .env.local), or
 * `pnpm staging scripture <command>` for the local test database.
 *
 *   sync [--only edition] [--force] [--no-vectors]   load new and changed texts of the catalogue, then their vectors
 *   status                                           editions, passages, vectors and warnings
 *   verse <work> <verse>                             everything the library has on one verse
 *   search <question> [--staff]                      what the search finds (no language model)
 *   ask <question> [--staff]                         answer one question
 *   eval [--answers] [--only work,work]              run test/support/scripture-questions.json
 */
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { parseArgs } from "node:util"
import { createSupabaseAdminClient } from "@/lib/server/admin"
import { answerScripture, findPassages } from "@/lib/server/scripture/chat"
import { embedScriptures, syncScriptures } from "@/lib/server/scripture/import"
import { scriptureDeps } from "@/lib/server/scripture/knowledge"
import { evaluate, type EvalQuestion } from "@/lib/server/scripture/evaluate"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")
const { positionals, values } = parseArgs({ allowPositionals: true, options: { only: { type: "string" }, force: { type: "boolean" }, "no-vectors": { type: "boolean" }, staff: { type: "boolean" }, answers: { type: "boolean" } } })
const [command, ...rest] = positionals

async function main() {
  const deps = () => scriptureDeps(!!values.staff)
  switch (command) {
    case "sync": {
      const results = await syncScriptures({ folder: ".scripture-cache", only: values.only, force: values.force, log: console.info })
      for (const r of results) {
        console.info(`${r.outcome.padEnd(10)} ${r.edition} (${r.passages} passages)${r.message ? ` ${r.message}` : ""}`)
        for (const w of r.warnings) console.info(`           note: ${w}`)
      }
      if (!values["no-vectors"]) {
        const { added, waiting, stopped } = await embedScriptures(console.info)
        console.info(`${added} vectors added${stopped ? `; ${waiting} wait: ${stopped}` : ""}`)
      }
      if (results.some((r) => r.outcome === "failed")) process.exitCode = 1
      return
    }
    case "status": {
      const db = createSupabaseAdminClient()
      const [stats, editions] = await Promise.all([db.rpc("scripture_stats"), db.from("scripture_editions").select("key, visibility, error, warnings").order("key")])
      if (stats.error || editions.error) throw new Error((stats.error ?? editions.error)!.message)
      for (const e of editions.data) {
        const s = stats.data.find((x) => x.edition === e.key)
        console.info(`${e.key.padEnd(24)} ${e.visibility.padEnd(7)} ${s?.verses ?? 0} verses, ${s?.passages ?? 0} passages, ${s?.vectors ?? 0} vectors, ${(e.warnings as unknown[]).length} notes${e.error ? ` ERROR ${e.error}` : ""}`)
      }
      return
    }
    case "verse": {
      for (const h of await deps().store.at(rest[0], [rest[1]])) console.info(`[${h.edition} ${h.address}${h.part ? ` part ${h.part + 1}` : ""}${h.page ? `, p. ${h.page}` : ""}] ${h.content.slice(0, 400)}\n`)
      return
    }
    case "search": {
      const { hits, focus, missing } = await findPassages({ question: rest.join(" "), works: [], schools: [], languages: [] }, null, deps())
      if (missing) console.info(missing)
      if (focus.length) console.info(`Verses: ${focus.map((f) => `${f.work} ${f.verse}`).join(", ")}`)
      for (const h of hits.slice(0, 10)) console.info(`${h.score.toFixed(3)} ${h.edition} ${h.address}: ${h.content.slice(0, 160).replace(/\n/g, " ")}`)
      return
    }
    case "ask": {
      const { model, ...d } = deps()
      if (!model) throw new Error("No language model is set up.")
      console.info(JSON.stringify(await answerScripture({ question: rest.join(" "), works: [], schools: [], languages: [] }, [], { ...d, model }), null, 2))
      return
    }
    case "eval": {
      const questions = JSON.parse(await readFile("test/support/scripture-questions.json", "utf8")) as EvalQuestion[]
      const only = values.only?.split(",")
      const report = await evaluate(only ? questions.filter((q) => only.includes(q.work ?? "bhagavad-gita")) : questions, deps(), !!values.answers)
      for (const line of report.lines) console.info(line)
      console.info(report.summary)
      return
    }
    default:
      throw new Error("Commands: sync, status, verse, search, ask, eval")
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
