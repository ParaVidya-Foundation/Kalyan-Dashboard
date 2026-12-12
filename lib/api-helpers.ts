import { NextResponse } from "next/server"
import type { ZodSchema } from "zod"
import { ChartInputError } from "./astro/chart"

const MAX_BODY_BYTES = 32 * 1024

export function jsonError(message: string, status: number, details?: unknown) {
  return NextResponse.json({ error: message, ...(details ? { details } : {}) }, { status })
}

/** The request body, or null once it passes the limit (Content-Length can be absent or wrong). */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return null
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** Parse and validate a JSON request body. Returns either data or a ready error response. */
export async function parseJson<T>(request: Request, schema: ZodSchema<T>): Promise<{ data: T } | { response: NextResponse }> {
  let body: unknown
  try {
    const bytes = await readLimited(request, MAX_BODY_BYTES)
    if (!bytes) return { response: jsonError("Request body too large", 413) }
    body = JSON.parse(new TextDecoder().decode(bytes))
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
