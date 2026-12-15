import "server-only"
import { parseReply, postProvider } from "./http"
import type { Embedder, JsonModel } from "./types"

/**
 * Models on this computer through Ollama: free and private, but slow without a graphics card. Uses
 * its own API rather than the OpenAI-compatible one, which cannot set the context size: with the
 * small default, long prompts lose their beginning without any error.
 */
const CONTEXT = 8192

export function ollamaModel(baseUrl: string, model: string): JsonModel {
  return {
    provider: "ollama",
    model,
    deadlineMs: 15 * 60_000,
    async json({ system, user, schema, maxTokens, signal }) {
      const body = {
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        format: schema,
        think: false,
        stream: false,
        options: { num_ctx: CONTEXT, num_predict: Math.min(maxTokens, 2000), temperature: 0.1 },
      }
      const reply = await postProvider<{ message?: { content?: string }; prompt_eval_count?: number; eval_count?: number }>("Ollama", `${baseUrl}/api/chat`, body, signal)
      return { value: parseReply("Ollama", reply.message?.content), usage: { input: reply.prompt_eval_count ?? 0, output: reply.eval_count ?? 0 } }
    },
  }
}

export function ollamaEmbedder(baseUrl: string, model: string): Embedder {
  return {
    provider: "ollama",
    model,
    batch: 8,
    levels: { strong: 0.6, weak: 0.4 },
    async embed(texts, signal) {
      const reply = await postProvider<{ embeddings?: number[][]; prompt_eval_count?: number }>("Ollama", `${baseUrl}/api/embed`, { model, input: texts }, signal)
      return { vectors: reply.embeddings ?? [], usage: { input: reply.prompt_eval_count ?? 0, output: 0 } }
    },
  }
}
