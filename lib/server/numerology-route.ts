import "server-only"
import { NextResponse } from "next/server"
import { jsonError } from "@/lib/api-helpers"
import { NumerologyError } from "./numerology"
import { fromThisSite } from "./origin"
import { tooMany } from "./rate-limit"

/** Shared by the numerology routes: other sites and floods are refused, answers are never cached, and errors say what to do. */
export async function answer(request: Request, work: () => Promise<unknown>): Promise<NextResponse> {
  if (request.method !== "GET" && !fromThisSite(request)) return jsonError("Not allowed.", 403)
  const busy = tooMany(request, "calculation")
  if (busy) return busy
  try {
    const result = await work()
    return result instanceof NextResponse ? result : NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof NumerologyError) return jsonError(error.message, error.status)
    console.error("[numerology]", error instanceof Error ? error.message : "unknown error")
    return jsonError("Something went wrong. Please try again.", 500)
  }
}
