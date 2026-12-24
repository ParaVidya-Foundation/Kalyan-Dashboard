import "server-only"
import { setTimeout as wait } from "node:timers/promises"
import { ProviderError, type Embedder } from "./providers"

const toVector = (values: number[]) => {
  const length = Math.hypot(...values) || 1
  return `[${values.map((v) => (v / length).toFixed(5)).join(",")}]`
}

/** Seconds to wait after each failure that may pass by itself. */
const WAITS = [5, 20, 60]

/** Vectors for book passages, in batches the provider accepts. A busy provider is tried again after a while. */
export async function embedPassages(embedder: Embedder, texts: string[], stop?: AbortSignal): Promise<string[]> {
  const vectors: string[] = []
  for (let i = 0; i < texts.length; i += embedder.batch) {
    for (let attempt = 0; ; attempt++) {
      try {
        const signal = AbortSignal.timeout(embedder.provider === "ollama" ? 10 * 60_000 : 60_000)
        vectors.push(...(await embedder.embed(texts.slice(i, i + embedder.batch), signal)).vectors.map(toVector))
        break
      } catch (error) {
        if (!(error instanceof ProviderError) || !error.retryable || attempt >= WAITS.length) throw error
        await wait(WAITS[attempt] * 1000, undefined, { signal: stop })
      }
    }
  }
  return vectors
}

const recent = new Map<string, string>()

/**
 * Turns questions into vectors. Returns null when that is not possible right now: search then uses
 * keywords, which finds less but invents nothing.
 */
export function questionEmbedder(embedder: Embedder | null): (text: string) => Promise<string | null> {
  return async (text) => {
    if (!embedder) return null
    const key = `${embedder.provider}/${embedder.model}\n${text}`
    const known = recent.get(key)
    if (known) return known
    try {
      const vector = toVector((await embedder.embed([text], AbortSignal.timeout(embedder.provider === "ollama" ? 120_000 : 10_000))).vectors[0])
      if (recent.size >= 200) recent.delete(recent.keys().next().value!)
      recent.set(key, vector)
      return vector
    } catch {
      return null // already logged by the provider layer
    }
  }
}
