import "server-only"
import { VECTOR_SIZE } from "../config"
import { parseReply, postProvider } from "./http"
import type { Embedder, JsonModel, Reranker } from "./types"

/**
 * Cloudflare Workers AI. On the free Workers plan the daily allowance (10,000 neurons) ends in an
 * error, never in a bill. Cloudflare states that it neither keeps nor trains on what is sent:
 * https://developers.cloudflare.com/workers-ai/platform/data-usage/
 */
type Account = { accountId: string; token: string }
type ChatReply = { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
type EmbedReply = { data?: { index: number; embedding: number[] }[]; usage?: { total_tokens?: number; prompt_tokens?: number } }
type RerankReply = { result?: { response?: { id: number; score: number }[] } }

const base = ({ accountId }: Account) => `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai`
/** Not every reply says how many tokens it used; four characters each is close for English. */
const guess = (...texts: string[]) => Math.ceil(texts.reduce((n, t) => n + t.length, 0) / 4)

export function cloudflareModel(account: Account, model: string): JsonModel {
  return {
    provider: "cloudflare",
    model,
    deadlineMs: 50_000,
    async json({ system, user, schema, maxTokens, signal }) {
      const body = {
        model,
        // Not every model here obeys response_format, so the schema is in the prompt as well.
        messages: [{ role: "system", content: `${system}\n\nReply with one JSON object and nothing else. It must match this JSON Schema:\n${JSON.stringify(schema)}` }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema } },
        chat_template_kwargs: { enable_thinking: false },
        temperature: 0.1,
        // Free neurons are spent on output first; answers are a few paragraphs.
        max_tokens: Math.min(maxTokens, 2500),
      }
      const reply = await postProvider<ChatReply>("Cloudflare", `${base(account)}/v1/chat/completions`, body, signal, account.token)
      const content = reply.choices?.[0]?.message?.content ?? undefined
      const usage = { input: reply.usage?.prompt_tokens ?? guess(system, user), output: reply.usage?.completion_tokens ?? guess(content ?? "") }
      return { value: parseReply("Cloudflare", content), usage }
    },
  }
}

export function cloudflareEmbedder(account: Account, model: string): Embedder {
  return {
    provider: "cloudflare",
    model,
    batch: 20,
    levels: { strong: 0.6, weak: 0.4 },
    async embed(texts, signal) {
      const reply = await postProvider<EmbedReply>("Cloudflare", `${base(account)}/v1/embeddings`, { model, input: texts }, signal, account.token)
      const vectors = [...(reply.data ?? [])].sort((a, b) => a.index - b.index).map((d) => d.embedding.slice(0, VECTOR_SIZE))
      return { vectors, usage: { input: reply.usage?.total_tokens ?? reply.usage?.prompt_tokens ?? guess(...texts), output: 0 } }
    },
  }
}

export function cloudflareReranker(account: Account, model: string): Reranker {
  return {
    provider: "cloudflare",
    model,
    async rank(query, texts, signal) {
      const reply = await postProvider<RerankReply>("Cloudflare", `${base(account)}/run/${model}`, { query, contexts: texts.map((text) => ({ text })), top_k: texts.length }, signal, account.token)
      const order = (reply.result?.response ?? []).filter((r) => Number.isInteger(r.id) && r.id >= 0 && r.id < texts.length).sort((a, b) => b.score - a.score)
      return { order: order.map((r) => r.id), usage: { input: guess(...texts) + texts.length * guess(query), output: 0 } }
    },
  }
}
