import "server-only"
import { ProviderError, type ProviderErrorKind } from "./types"

/** POST JSON to a provider. Error messages never contain the key or the request. */
export async function postProvider<T>(name: string, url: string, body: unknown, signal: AbortSignal, apiKey?: string): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
      // Never carry the key to another address.
      redirect: "error",
    })
    text = await response.text()
  } catch (error) {
    throw new ProviderError("down", `${name} did not respond (${error instanceof Error ? error.name : "unknown"}).`)
  }
  let data: unknown = null
  try {
    data = JSON.parse(text)
  } catch {
    // Reported below.
  }
  if (response.ok && data) return data as T
  const problem = (data ?? {}) as { error?: { code?: string; message?: string } | string; code?: string; message?: string }
  const { code = "", message = "" } = typeof problem.error === "object" ? problem.error : { code: problem.code, message: problem.error ?? problem.message }
  throw new ProviderError(kindOf(response.status, code, message), `${name} answered ${response.status} ${code}: ${message.slice(0, 200)}`)
}

/** Model Studio reports several different problems with the same status, so the code decides first. */
export function kindOf(status: number, code: string | null, message: string): ProviderErrorKind {
  const text = `${code} ${message}`
  if (/FreeTierOnly|free tier|insufficient_quota|Arrearage|AllocationQuota/i.test(text)) return "quota"
  if (/data_?inspection/i.test(text)) return "declined"
  if (status === 429) return "busy"
  if (status >= 500 || status === 408 || status < 400) return "down"
  return "setup"
}

export function parseReply(name: string, content: string | undefined): unknown {
  try {
    // Small models sometimes wrap JSON in a code fence.
    return JSON.parse((content ?? "").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""))
  } catch {
    throw new ProviderError("down", `${name} returned no usable JSON.`)
  }
}
