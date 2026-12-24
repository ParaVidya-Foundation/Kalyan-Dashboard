import "server-only"
import { neurons } from "@/lib/books/usage"
import { createSupabaseAdminClient } from "../../admin"
import { bookConfig, VECTOR_SIZE, type BookConfig } from "../config"
import { anthropicModel } from "./anthropic"
import { cloudflareEmbedder, cloudflareModel, cloudflareReranker } from "./cloudflare"
import { ollamaEmbedder, ollamaModel } from "./ollama"
import { qwenEmbedder, qwenModel } from "./qwen"
import { ProviderError, type Embedder, type JsonModel, type Reranker, type Usage } from "./types"

export * from "./types"

/** The language model chosen by BOOK_LLM_PROVIDER, or null while its key is missing. */
export function selectModel(config: BookConfig = bookConfig()): JsonModel | null {
  const { provider, model } = config.llm
  if (provider === "qwen") return config.qwen && metered(qwenModel(config.qwen, model))
  if (provider === "cloudflare") return config.cloudflare && metered(cloudflareModel(config.cloudflare, model))
  if (provider === "ollama") return metered(ollamaModel(config.ollamaUrl, model))
  return config.anthropicKey ? metered(anthropicModel(config.anthropicKey, model)) : null
}

/** The embedding model chosen by BOOK_EMBED_PROVIDER, or null: search then uses keywords only. */
export function selectEmbedder(config: BookConfig = bookConfig()): Embedder | null {
  const { provider, model } = config.embed
  const embedder = provider === "qwen" ? config.qwen && qwenEmbedder(config.qwen, model) : provider === "cloudflare" ? config.cloudflare && cloudflareEmbedder(config.cloudflare, model) : provider === "ollama" ? ollamaEmbedder(config.ollamaUrl, model) : null
  if (!embedder) return null
  return {
    ...embedder,
    embed: (texts, signal) =>
      meter(embedder, "embed", signal, async () => {
        const result = await embedder.embed(texts, signal)
        if (result.vectors.length !== texts.length || result.vectors.some((v) => v.length !== VECTOR_SIZE)) {
          throw new ProviderError("setup", `${embedder.model} did not return ${VECTOR_SIZE}-number vectors. Choose another BOOK_EMBED_MODEL.`)
        }
        return result
      }),
  }
}

/** The model that puts search results in order, or null: they then stay as the search ranked them. */
export function selectReranker(config: BookConfig = bookConfig()): Reranker | null {
  if (config.rerank.provider !== "cloudflare" || !config.cloudflare) return null
  const reranker = cloudflareReranker(config.cloudflare, config.rerank.model)
  return { ...reranker, rank: (query, texts, signal) => meter(reranker, "rerank", signal, () => reranker.rank(query, texts, signal)) }
}

/** How vectors are labelled, so vectors of different models are never compared. */
export const embedderId = (e: Pick<Embedder, "provider" | "model">) => `${e.provider}/${e.model}`

const metered = (model: JsonModel): JsonModel => ({ ...model, json: (input) => meter(model, "chat", input.signal, () => model.json(input)) })

/**
 * Around every model call: stop when the token budget is used up, try once more after a passing
 * problem, and write one line to the usage log (tokens and timing, never the text).
 */
async function meter<T extends { usage: Usage }>({ provider, model }: { provider: string; model: string }, purpose: "chat" | "embed" | "rerank", signal: AbortSignal, call: () => Promise<T>): Promise<T> {
  const db = createSupabaseAdminClient()
  const { tokenBudget: budget, dailyNeurons } = bookConfig()
  if (budget) {
    const { data, error } = await db.rpc("book_ai_tokens", { p_provider: provider, p_model: model })
    // If usage cannot be read, the budget cannot be kept, so do not spend.
    if (error) throw new ProviderError("down", `The token budget could not be checked (${error.code}).`)
    if (data >= budget) throw new ProviderError("quota", `The token budget for ${model} is used up (BOOK_AI_TOKEN_BUDGET=${budget}).`)
  }
  if (provider === "cloudflare" && dailyNeurons) {
    if (neurons({ provider, model, input: 1, output: 1 }) === null) throw new ProviderError("setup", `The price of ${model} is not known, so the free allowance cannot be kept. Add it to lib/books/usage.ts.`)
    const { data, error } = await db.rpc("book_ai_today", { p_provider: provider })
    if (error) throw new ProviderError("down", `Today's AI use could not be checked (${error.code}).`)
    const used = data.reduce((n, u) => n + (neurons({ provider, ...u }) ?? 0), 0)
    if (used >= dailyNeurons) throw new ProviderError("quota", `Today's free Cloudflare allowance is used up (${Math.round(used)} of ${dailyNeurons} neurons). It starts again at midnight UTC.`)
  }
  for (let attempt = 1; ; attempt++) {
    const started = Date.now()
    const log = async (usage: Usage, outcome: string) => {
      const { error } = await db.from("book_ai_usage").insert({ provider, model, purpose, input_tokens: usage.input, output_tokens: usage.output, duration_ms: Date.now() - started, outcome })
      if (error) console.error("[books] usage not logged", error.code)
    }
    try {
      const result = await call()
      await log(result.usage, "ok")
      return result
    } catch (error) {
      const problem = error instanceof ProviderError ? error : new ProviderError("down", error instanceof Error ? error.message : "Unknown error")
      await log({ input: 0, output: 0 }, problem.kind)
      console.error(`[books] ${problem.message}`)
      if (!problem.retryable || attempt === 2 || signal.aborted) throw problem
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
}
