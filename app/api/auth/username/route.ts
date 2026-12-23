import { NextResponse } from "next/server"
import { z } from "zod"
import { parseJson } from "@/lib/api-helpers"
import { isSupabaseConfigured } from "@/lib/server/env"
import { tooMany } from "@/lib/server/rate-limit"
import { getSessionUser } from "@/lib/server/session"
import { checkUsername } from "@/lib/server/usernames"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const text = z.string().max(80)
const schema = z.object({ username: text, first: text, middle: text, last: text })

/** POST a username and a name: whether it is free, and free ones for that name. POST, so that no name ends up in an address or a log. */
export async function POST(request: Request) {
  const limited = tooMany(request, "username")
  if (limited) return limited
  const body = await parseJson(request, schema)
  if ("response" in body) return body.response
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 503 })
  const { username, ...name } = body.data
  const answer = await checkUsername(username, name, (await getSessionUser())?.id ?? null)
  return answer ? NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 503 })
}
