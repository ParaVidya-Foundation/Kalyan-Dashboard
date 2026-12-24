import "server-only"
import { z } from "zod"

export const BOOK_BUCKET = "book-files"
/** Every embedding provider must return vectors of this length (the column is halfvec(1024)). */
export const VECTOR_SIZE = 1024

export const LLM_PROVIDERS = ["anthropic", "qwen", "ollama", "cloudflare"] as const
export const EMBED_PROVIDERS = ["none", "qwen", "ollama", "cloudflare"] as const
export const RERANK_PROVIDERS = ["none", "cloudflare"] as const

const DEFAULT_LLM = { anthropic: "claude-opus-5-5", qwen: "qwen3.8-flash", ollama: "qwen3:4b", cloudflare: "@cf/google/gemma-4-26b-a4b-it" } as const
const DEFAULT_EMBED = { none: "", qwen: "text-embedding-v4", ollama: "bge-m3", cloudflare: "@cf/baai/bge-m3" } as const
const DEFAULT_RERANK = "@cf/baai/bge-reranker-base"

const count = (fallback: number) => z.coerce.number().int().min(0).max(1_000_000_000).default(fallback)
const modelName = z.string().trim().regex(/^@?[\w.:/-]{1,100}$/)
const isLocal = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
const url = (allowed: (url: URL) => boolean, message: string) =>
  z.string().trim().refine((v) => URL.canParse(v) && allowed(new URL(v)), message).transform((v) => v.replace(/\/+$/, ""))

const schema = z.object({
  BOOK_LLM_PROVIDER: z.enum(LLM_PROVIDERS).default("anthropic"),
  BOOK_LLM_MODEL: modelName.optional(),
  BOOK_EMBED_PROVIDER: z.enum(EMBED_PROVIDERS).default("none"),
  BOOK_EMBED_MODEL: modelName.optional(),
  BOOK_RERANK_PROVIDER: z.enum(RERANK_PROVIDERS).default("none"),
  BOOK_RERANK_MODEL: modelName.optional(),
  ANTHROPIC_API_KEY: z.string().trim().min(20).optional(),
  QWEN_API_KEY: z.string().trim().min(20).optional(),
  // Questions and the key go to this address, so only Alibaba Cloud's own hosts are accepted.
  QWEN_BASE_URL: url((u) => u.protocol === "https:" && u.hostname.endsWith(".aliyuncs.com"), "must be an https address on aliyuncs.com").optional(),
  CLOUDFLARE_ACCOUNT_ID: z.string().trim().regex(/^[0-9a-f]{32}$/i, "must be the 32 characters of the account id").optional(),
  CLOUDFLARE_AI_TOKEN: z.string().trim().min(20).optional(),
  OLLAMA_BASE_URL: url((u) => u.protocol === "https:" || isLocal(u), "must be this computer, or use https").default("http://127.0.0.1:11434"),
  BOOK_AI_TOKEN_BUDGET: count(0),
  // Below the free 10,000, so that even an account on a paid plan is never billed. 0 switches the check off.
  BOOK_AI_DAILY_NEURONS: count(9500),
  BOOK_CHAT_PER_MINUTE: count(6),
  BOOK_CHAT_PER_DAY: count(40),
  BOOK_CHAT_SITE_PER_DAY: count(500),
})

/**
 * Book chat settings. A wrong value is an error, never a silent default: a mistyped provider must
 * not end up on a paid one, and a mistyped limit must not switch a limit off.
 */
export function bookConfig(source: Record<string, string | undefined> = process.env) {
  // An empty line in .env counts as "not set".
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(source).filter(([, v]) => v?.trim())))
  if (!parsed.success) throw new Error(`Book chat configuration error: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`)
  const env = parsed.data
  return {
    llm: { provider: env.BOOK_LLM_PROVIDER, model: env.BOOK_LLM_MODEL ?? DEFAULT_LLM[env.BOOK_LLM_PROVIDER] },
    embed: { provider: env.BOOK_EMBED_PROVIDER, model: env.BOOK_EMBED_MODEL ?? DEFAULT_EMBED[env.BOOK_EMBED_PROVIDER] },
    rerank: { provider: env.BOOK_RERANK_PROVIDER, model: env.BOOK_RERANK_MODEL ?? DEFAULT_RERANK },
    cloudflare: env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_AI_TOKEN ? { accountId: env.CLOUDFLARE_ACCOUNT_ID, token: env.CLOUDFLARE_AI_TOKEN } : null,
    anthropicKey: env.ANTHROPIC_API_KEY,
    qwen: env.QWEN_API_KEY && env.QWEN_BASE_URL ? { apiKey: env.QWEN_API_KEY, baseUrl: env.QWEN_BASE_URL } : null,
    ollamaUrl: env.OLLAMA_BASE_URL,
    /** Stop calling a model after this many tokens in total. 0 means no such limit. */
    tokenBudget: env.BOOK_AI_TOKEN_BUDGET,
    dailyNeurons: env.BOOK_AI_DAILY_NEURONS,
    limits: { perMinute: env.BOOK_CHAT_PER_MINUTE, perDay: env.BOOK_CHAT_PER_DAY, sitePerDay: env.BOOK_CHAT_SITE_PER_DAY },
  }
}
export type BookConfig = ReturnType<typeof bookConfig>
