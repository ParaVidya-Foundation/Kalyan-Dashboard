import "server-only"
import Anthropic from "@anthropic-ai/sdk"
import { parseReply } from "./http"
import { ProviderError, type JsonModel } from "./types"

export function anthropicModel(apiKey: string, model: string): JsonModel {
  // The base URL is fixed so that a stray ANTHROPIC_BASE_URL cannot redirect questions or the key.
  const client = new Anthropic({ apiKey, authToken: null, baseURL: "https://api.anthropic.com", timeout: 25_000, maxRetries: 0 })
  return {
    provider: "anthropic",
    model,
    deadlineMs: 50_000,
    async json({ system, user, schema, maxTokens, signal }) {
      try {
        const response = await client.beta.messages.create(
          {
            model,
            max_tokens: maxTokens,
            system,
            messages: [{ role: "user", content: user }],
            output_config: { effort: "low", format: { type: "json_schema", schema } },
            // If a safety check declines a question, Anthropic's recommended substitute model answers it.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal },
        )
        if (response.stop_reason === "refusal") throw new ProviderError("declined", "Claude declined this question.")
        const u = response.usage
        const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("")
        return { value: parseReply("Claude", text), usage: { input: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), output: u.output_tokens } }
      } catch (error) {
        if (error instanceof ProviderError) throw error
        if (error instanceof Anthropic.RateLimitError) throw new ProviderError("busy", "Claude is receiving too many requests.")
        if (error instanceof Anthropic.APIError && error.status && error.status < 500) {
          throw new ProviderError(/credit balance/i.test(error.message) ? "quota" : "setup", `Claude answered ${error.status}: ${error.message.slice(0, 200)}`)
        }
        throw new ProviderError("down", `Claude did not respond (${error instanceof Error ? error.name : "unknown"}).`)
      }
    },
  }
}
