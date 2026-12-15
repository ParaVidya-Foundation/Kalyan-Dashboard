import "server-only"
import { VECTOR_SIZE } from "../config"
import { parseReply, postProvider } from "./http"
import type { Embedder, JsonModel } from "./types"

/** Alibaba Cloud Model Studio, through its OpenAI-compatible API. */
type Account = { apiKey: string; baseUrl: string }
type ChatReply = { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number } }
type EmbedReply = { data?: { index: number; embedding: number[] }[]; usage?: { total_tokens: number } }

export function qwenModel({ apiKey, baseUrl }: Account, model: string): JsonModel {
  return {
    provider: "qwen",
    model,
    deadlineMs: 50_000,
    async json({ system, user, schema, maxTokens, signal }) {
      const body = {
        model,
        messages: [{ role: "system", content: `${system}\n\nReply with JSON that matches the given schema.` }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema } },
        // On by default for these models; slow and billed, and every quote is checked anyway.
        enable_thinking: false,
        temperature: 0.1,
        max_tokens: maxTokens,
      }
      const reply = await postProvider<ChatReply>("Qwen", `${baseUrl}/chat/completions`, body, signal, apiKey)
      return { value: parseReply("Qwen", reply.choices?.[0]?.message?.content), usage: { input: reply.usage?.prompt_tokens ?? 0, output: reply.usage?.completion_tokens ?? 0 } }
    },
  }
}

export function qwenEmbedder({ apiKey, baseUrl }: Account, model: string): Embedder {
  return {
    provider: "qwen",
    model,
    batch: 10,
    levels: { strong: 0.6, weak: 0.3 },
    async embed(texts, signal) {
      const reply = await postProvider<EmbedReply>("Qwen", `${baseUrl}/embeddings`, { model, input: texts, dimensions: VECTOR_SIZE, encoding_format: "float" }, signal, apiKey)
      const vectors = [...(reply.data ?? [])].sort((a, b) => a.index - b.index).map((d) => d.embedding)
      return { vectors, usage: { input: reply.usage?.total_tokens ?? 0, output: 0 } }
    },
  }
}
