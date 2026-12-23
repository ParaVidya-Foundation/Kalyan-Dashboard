import "server-only"
import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { cloudChangeSchema, cloudSaveSchema, type AccountChart } from "@/lib/account/details"
import { ChartInputError, computeBirthChart } from "@/lib/astro/chart"
import { changeChart, deleteAccountChart, keepChart } from "./profile-data"
import { fromThisSite } from "./origin"
import { tooMany } from "./rate-limit"
import { getSessionUser } from "./session"

/** Kundli Cloud's writes. Every query runs as the signed-in person, so RLS keeps it to their own rows. */
const DOWN = "Your account couldn't be reached. Please try again."
const kept = (chart: AccountChart) => NextResponse.json({ chart }, { headers: { "Cache-Control": "private, no-store" } })

async function asMember(request: Request, work: () => Promise<NextResponse>): Promise<NextResponse> {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  try {
    const user = await getSessionUser()
    if (user?.status !== "active") return jsonError("Sign in first.", 401)
    return tooMany(request, "calculation", user.id) ?? (await work())
  } catch (error) {
    if (error instanceof ChartInputError || error instanceof RangeError) return jsonError(error.message, 400)
    // Birth details never reach the log.
    console.error("[kundli-cloud]", error instanceof Error ? error.name : "unknown error")
    return jsonError(DOWN, 503)
  }
}

export const keep = (request: Request) =>
  asMember(request, async () => {
    const body = await parseJson(request, cloudSaveSchema)
    if ("response" in body) return body.response
    const { tags, ...item } = body.data
    const result = await keepChart(item, computeBirthChart(item.input, item.options ?? {}), tags)
    if (result === "limit") return jsonError("Your account is full. Delete a kundli you no longer need first.", 409)
    return result === "failed" ? jsonError(DOWN, 503) : kept(result)
  })

export const change = (request: Request, id: string) =>
  asMember(request, async () => {
    if (!z.uuid().safeParse(id).success) return jsonError("This kundli is no longer in your account.", 404)
    const body = await parseJson(request, cloudChangeSchema)
    if ("response" in body) return body.response
    const { chart: item, tags } = body.data
    const result = await changeChart(id, item ? { item, chart: computeBirthChart(item.input, item.options ?? {}) } : null, tags)
    if (result === "missing") return jsonError("This kundli is no longer in your account.", 404)
    if (result === "duplicate") return jsonError("You already have this kundli.", 409)
    if (result === "own-date") return jsonError("Your own birth date must be from 1900 onwards and not in the future.", 400)
    return result === "failed" ? jsonError(DOWN, 503) : kept(result)
  })

export const remove = (request: Request, id: string) =>
  asMember(request, async () => (z.uuid().safeParse(id).success && (await deleteAccountChart(id)) ? NextResponse.json({ ok: true }) : jsonError("This kundli is no longer in your account.", 404)))
