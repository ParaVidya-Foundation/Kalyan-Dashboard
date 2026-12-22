import "server-only"
import { createHmac } from "node:crypto"
import { cache } from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import { clientIpFrom } from "@/lib/auth/client-ip"
import { sampleAnswer } from "@/lib/research/samples"
import type { Me } from "@/lib/research/types"
import { createSupabaseAdminClient } from "../admin"
import { getSupabaseSecretKey, isSupabaseConfigured } from "../env"
import { createSupabaseServerClient } from "../supabase"

/**
 * Research data. `asUser` runs a database function as the person making the request, and the
 * function decides what they may do (supabase/migrations/20261218100200_research_functions.sql).
 * `asServer` uses the secret key, for the few functions that only the server may call.
 */
export class ResearchError extends Error {
  constructor(message: string, readonly status: number, readonly needs?: "sign-in" | "two-step") {
    super(message)
    this.name = "ResearchError"
  }
}
const UNAVAILABLE = "The research library is not available at the moment. Please try again later."

type Failure = { code?: string; message: string }
function explain(error: Failure, fn: string): ResearchError {
  if (error.message === "MFA_REQUIRED") return new ResearchError("Please confirm your two-step sign-in first.", 403, "two-step")
  if (error.code === "42501" && !/^permission denied/.test(error.message)) return new ResearchError(error.message, 403, /sign in/i.test(error.message) ? "sign-in" : undefined)
  // Functions that only signed-in people may call are refused by the database itself.
  if (error.code === "42501") return new ResearchError("Please sign in first.", 401, "sign-in")
  if (error.code === "P0001") return new ResearchError(error.message, 409)
  // Blogs: somebody else, or another window, saved this article in the meantime.
  if (error.code === "BL001") return new ResearchError(error.message, 412)
  if (error.code === "54000") return new ResearchError(error.message, 429)
  if (error.code === "23514" || error.code === "22P02" || error.code === "23502" || error.code === "22008") return new ResearchError("Some of the details are too long or not valid.", 400)
  console.error("[research]", fn, error.code, error.message)
  return new ResearchError(UNAVAILABLE, 503)
}

async function call<T>(db: unknown, fn: string, args: object): Promise<T> {
  // The functions are typed by their callers: lib/research/types.ts describes what each returns.
  const { data, error } = await (db as SupabaseClient).rpc(fn, args)
  if (error) throw explain(error, fn)
  return data as T
}

export async function asUser<T>(fn: string, args: object = {}): Promise<T> {
  if (!isSupabaseConfigured()) throw new ResearchError(UNAVAILABLE, 503)
  return call<T>(await createSupabaseServerClient(), fn, args)
}
export async function asServer<T>(fn: string, args: object = {}): Promise<T> {
  if (!isSupabaseConfigured()) throw new ResearchError(UNAVAILABLE, 503)
  return call<T>(createSupabaseAdminClient(), fn, args)
}

/** For pages: the data. While the library can't be reached (not set up yet, or down): an example marked as one, or null. */
export async function tryUser<T>(fn: string, args: object = {}): Promise<T | null> {
  try {
    return await asUser<T>(fn, args)
  } catch (error) {
    if (error instanceof ResearchError && error.status === 503) return sampleAnswer(fn, args) as T | null
    throw error
  }
}

/** The signed-in person's research account, or null for guests. */
export const getMe = cache((): Promise<Me | null> => asUser<Me | null>("research_me").catch(() => null))

/** A stand-in for a visitor that can't be turned back into an address. `period` limits how long it stays the same. */
export function visitorKey(request: Request, period: string, who?: string | null): string | null {
  const ip = clientIpFrom(request.headers)
  const id = who ? `user:${who}` : ip && `${ip}|${request.headers.get("user-agent") ?? ""}`
  return id ? createHmac("sha256", getSupabaseSecretKey()).update(`research|${period}|${id}`).digest("hex").slice(0, 32) : null
}
