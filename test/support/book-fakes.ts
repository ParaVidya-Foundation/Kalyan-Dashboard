import { createServer } from "node:http"
import { foldText } from "@/lib/books/text"
import type { BookModel } from "@/lib/server/books/llm"

/**
 * Stand-ins for the two AI models, for tests only. They are deterministic and know nothing, so a
 * test that passes proves the pipeline around them, not the quality of real answers.
 */

const COMMON = new Set("a an and are at be by for from in is it its must of on or that the to what when how long does do which who with represent this sentence searching relevant passages".split(" "))

/** A bag-of-words vector: texts that share words are similar. */
export function fakeEmbedding(text: string): number[] {
  const vector = new Array<number>(1024).fill(0)
  for (const word of foldText(text).match(/[a-z]+/g) ?? []) {
    if (COMMON.has(word)) continue
    let hash = 7
    for (const c of word) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
    vector[hash % 1024] += 1
  }
  const length = Math.hypot(...vector) || 1
  return vector.map((v) => v / length)
}

/** A server that speaks Ollama's embedding API, so the real provider code runs in the tests. */
export async function startFakeOllama() {
  const seen = { texts: 0 }
  const server = createServer(async (request, response) => {
    const parts: Buffer[] = []
    for await (const part of request) parts.push(part as Buffer)
    const { input } = JSON.parse(Buffer.concat(parts).toString()) as { input: string[] }
    seen.texts += input.length
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ embeddings: input.map(fakeEmbedding), prompt_eval_count: input.length * 10 }))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, seen, close: () => (server.closeAllConnections(), server.close()) }
}

type Calls = { plans: string[]; answers: { question: string; standalone: string; passages: number; history: number }[] }

/** Answers by copying the sentence that contains `needle(question)`; finds nothing otherwise. */
export function fakeModel(needle: (question: string) => string, rewrite: (question: string) => string = (q) => q): BookModel & { calls: Calls } {
  const calls: Calls = { plans: [], answers: [] }
  return {
    id: "fake-model",
    calls,
    async plan(question) {
      calls.plans.push(question)
      return { plan: { question: rewrite(question), keywords: "" }, usage: { input: 10, output: 5 } }
    },
    async answer({ question, standalone, history, passages }) {
      calls.answers.push({ question, standalone, passages: passages.length, history: history.length })
      const usage = { input: 100, output: 20 }
      const word = needle(standalone)
      const index = passages.findIndex((p) => p.content.includes(word))
      if (!word || index < 0) return { draft: { found: false, paragraphs: [], missing: "", followUps: [] }, usage }
      const at = passages[index].content.indexOf(word)
      const quote = passages[index].content.slice(at, at + 90).replace(/\s\S*$/, "")
      return { draft: { found: true, paragraphs: [{ text: `The book says: ${quote}`, sources: [{ passage: index + 1, quote }] }], missing: "", followUps: ["What else?"] }, usage }
    },
  }
}
