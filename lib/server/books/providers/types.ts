import "server-only"

/**
 * What Book AI Chat needs from a model provider. The search and answer code knows only these two
 * interfaces, so changing a provider is a change of environment variables.
 */

export type Usage = { input: number; output: number }

/** A language model that returns JSON matching a schema. */
export type JsonModel = {
  provider: string
  model: string
  json(input: { system: string; user: string; schema: Record<string, unknown>; maxTokens: number; signal: AbortSignal }): Promise<{ value: unknown; usage: Usage }>
  /** Longest wait for all model calls of one question. */
  deadlineMs: number
}

/** A model that turns text into vectors of VECTOR_SIZE numbers. */
export type Embedder = {
  provider: string
  model: string
  /** Most texts in one request. */
  batch: number
  embed(texts: string[], signal: AbortSignal): Promise<{ vectors: number[][]; usage: Usage }>
  /** Similarity scores mean different things per model: see `levels` in ../chat.ts. */
  levels: { strong: number; weak: number }
}

/** A model that reads a question and passages together, and puts the passages in order. */
export type Reranker = {
  provider: string
  model: string
  /** Positions in `texts`, most relevant first. */
  rank(query: string, texts: string[], signal: AbortSignal): Promise<{ order: number[]; usage: Usage }>
}

/**
 * setup: wrong key, address or model. quota: the free quota, budget or credit is used up.
 * busy: too many requests. declined: the provider's content check. down: no usable reply.
 */
export type ProviderErrorKind = "setup" | "quota" | "busy" | "declined" | "down"

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
  ) {
    super(message)
    this.name = "ProviderError"
  }
  get retryable() {
    return this.kind === "busy" || this.kind === "down"
  }
}
