import "server-only"
import { NextResponse } from "next/server"
import { z } from "zod"
import { fromThisSite } from "../origin"
import { ResearchError } from "./db"

export const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }

/** Run a route: ids are checked, errors become a status and a sentence, nothing internal is shown. */
export async function answer(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof ResearchError) return NextResponse.json({ error: error.message, needs: error.needs }, { status: error.status, headers: PRIVATE })
    console.error("[research]", error)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500, headers: PRIVATE })
  }
}
export const ok = (body: object, status = 200) => NextResponse.json(body, { status, headers: PRIVATE })

export const missing = () => new ResearchError("Not found.", 404)
export function idOf(value: string | null): string {
  const id = z.uuid().safeParse(value)
  if (!id.success) throw missing()
  return id.data
}
export function sameSite(request: Request) {
  if (!fromThisSite(request)) throw new ResearchError("Not allowed.", 403)
}
