import { NextResponse } from "next/server"
import type { ZodSchema } from "zod"
import { ChartInputError } from "./astro/chart"

const MAX_BODY_BYTES = 32 * 1024

export function jsonError(message: string, status: number, details?: unknown) {
  return NextResponse.json({ error: message, ...(details ? { details } : {}) }, { status })
}

/** Body text, or null once it passes the limit (Content-Length can be absent or wrong). */
async function readLimited(request: Request): Promise<string | null> {
  if (!request.body) return ""
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.byteLength
    if (size > MAX_BODY_BYTES) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
}

/** Parse and validate a JSON request body. Returns either data or a ready error response. */
export async function parseJson<T>(request: Request, schema: ZodSchema<T>): Promise<{ data: T } | { response: NextResponse }> {
  const length = Number(request.headers.get("content-length") ?? 0)
  if (length > MAX_BODY_BYTES) return { response: jsonError("Request body too large", 413) }
  let body: unknown
  try {
    const text = await readLimited(request)
    if (text === null) return { response: jsonError("Request body too large", 413) }
    body = JSON.parse(text)
  } catch {
    return { response: jsonError("Request body must be valid JSON", 400) }
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    return { response: jsonError(issues[0]?.message ?? "Invalid request", 400, issues) }
  }
  return { data: parsed.data }
}

export function handleRouteError(error: unknown) {
  if (error instanceof ChartInputError || error instanceof RangeError) {
    return jsonError(error.message, 400)
  }
  console.error("[astro-api]", error)
  return jsonError("Calculation failed. Please try again.", 500)
}
