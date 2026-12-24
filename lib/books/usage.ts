/**
 * How much of Cloudflare's free daily allowance (10,000 neurons, new at midnight UTC) tokens use.
 * Neurons per million tokens, from https://developers.cloudflare.com/workers-ai/platform/pricing/
 * (December 2026). An estimate: the dashboard at Cloudflare has the exact number.
 */
export const DAILY_NEURONS = 10_000
const RATES: Record<string, { input: number; output: number }> = {
  "@cf/baai/bge-m3": { input: 1075, output: 0 },
  "@cf/baai/bge-reranker-base": { input: 283, output: 0 },
  "@cf/google/gemma-4-26b-a4b-it": { input: 9091, output: 27273 },
  "@cf/qwen/qwen3-30b-a3b-fp8": { input: 4625, output: 30475 },
  "@cf/zai-org/glm-4.7-flash": { input: 5500, output: 36400 },
  "@cf/openai/gpt-oss-20b": { input: 18182, output: 27273 },
}
/** Null when the rate of this model is not known. */
export function neurons(u: { provider: string; model: string; input: number; output: number }): number | null {
  const rate = RATES[u.model]
  return u.provider !== "cloudflare" ? 0 : rate ? (u.input * rate.input + u.output * rate.output) / 1_000_000 : null
}
