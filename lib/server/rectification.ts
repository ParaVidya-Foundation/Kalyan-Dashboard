import "server-only"
import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError } from "@/lib/api-helpers"
import { AstroError } from "@/lib/astro/errors"
import { rectify, type RectificationResult } from "@/lib/astro/rectification/engine"
import { rectificationSchema, type RectificationInput } from "@/lib/astro/rectification/schema"
import { fixedOffsetToUtc, parseIsoDate, parseTime, zonedTimeToUtc } from "@/lib/astro/time"
import { createSupabaseAdminClient } from "./admin"
import type { Json } from "./database.types"
import { fromThisSite } from "./origin"
import { tooMany } from "./rate-limit"
import { getSessionUser } from "./session"
import { createSupabaseServerClient } from "./supabase"

/**
 * Birth time rectification on the server (supabase/migrations/20270102100000_rectification.sql). Reports hold birth
 * details and life events: they are read by their owner only, and nothing of them is ever logged.
 */
export class RectificationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
const DOWN = "Saved reports aren't available at the moment."
const GONE = "This report isn't here."

export const saveSchema = z.strictObject({ request: rectificationSchema, label: z.string().trim().min(1, "Please give the report a name.").max(80), consent: z.literal(true, "Please agree to keep your events in your account.") })

export type SavedRectification = { id: string; label: string; savedAt: string; confirmed: { date: string; time: string; at: string } | null }
export type FullRectification = { saved: SavedRectification; request: RectificationInput; result: RectificationResult }

type Row = { id: string; label: string; created_at: string; confirmed_date: string | null; confirmed_time: string | null; confirmed_at: string | null }
const LIST = "id, label, created_at, confirmed_date, confirmed_time, confirmed_at"
const saved = (r: Row): SavedRectification => ({ id: r.id, label: r.label, savedAt: r.created_at, confirmed: r.confirmed_date && r.confirmed_time && r.confirmed_at ? { date: r.confirmed_date, time: r.confirmed_time, at: r.confirmed_at } : null })

async function member() {
  const user = await getSessionUser()
  if (user?.status !== "active") throw new RectificationError("Please sign in first.", 401)
  return user
}

export async function calculate(request: RectificationInput): Promise<RectificationResult> {
  // The reader's own day may already be tomorrow here.
  const latest = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10)
  if (request.events.some((e) => e.date > latest)) throw new RectificationError("Events must have happened already.", 400)
  const { latitude, longitude, timezone } = request.birth.place
  return rectify(request, { at: new Date().toISOString(), latitude, longitude, timezone })
}

/** Calculated here from the request: what the browser shows is never taken as the report. */
export async function saveReport({ request, label }: z.output<typeof saveSchema>): Promise<SavedRectification> {
  const user = await member()
  const result = await calculate(request)
  const { data, error } = await createSupabaseAdminClient().from("rectification_reports")
    .insert({ user_id: user.id, label, request: request as unknown as Json, result: result as unknown as Json, engine_version: result.engine, rules_version: result.rules })
    .select(LIST).single()
  if (error) throw new RectificationError(error.code === "P0001" ? error.message : DOWN, error.code === "P0001" ? 409 : 503)
  return saved(data as Row)
}

/** These run as the person themself, so Row-Level Security limits them to their own reports. */
export async function listReports(): Promise<SavedRectification[]> {
  await member()
  const { data, error } = await (await createSupabaseServerClient()).from("rectification_reports").select(LIST).order("created_at", { ascending: false }).limit(20)
  if (error) throw new RectificationError(DOWN, 503)
  return (data as Row[]).map(saved)
}
const uuid = z.uuid()
export async function getReport(id: string): Promise<FullRectification> {
  await member()
  if (!uuid.safeParse(id).success) throw new RectificationError(GONE, 404)
  const { data, error } = await (await createSupabaseServerClient()).from("rectification_reports").select(`${LIST}, request, result`).eq("id", id).maybeSingle()
  if (error) throw new RectificationError(DOWN, 503)
  if (!data) throw new RectificationError(GONE, 404)
  const row = data as unknown as Row & Pick<FullRectification, "request" | "result">
  return { saved: saved(row), request: row.request, result: row.result }
}
export async function deleteReport(id: string): Promise<void> {
  await member()
  if (!uuid.safeParse(id).success) throw new RectificationError(GONE, 404)
  const { data, error } = await (await createSupabaseServerClient()).from("rectification_reports").delete().eq("id", id).select("id")
  if (error) throw new RectificationError(DOWN, 503)
  if (!data?.length) throw new RectificationError(GONE, 404)
}

/** Keeps the time the owner chose beside the original, or takes the choice back. It must lie in the time that was searched. */
export async function confirmTime(id: string, choice: { date: string; time: string } | null): Promise<SavedRectification> {
  const user = await member()
  const { request, result } = await getReport(id)
  let row: { confirmed_date: string | null; confirmed_time: string | null; confirmed_at: string | null } = { confirmed_date: null, confirmed_time: null, confirmed_at: null }
  if (choice) {
    const clock = parseTime(choice.time)!
    const wall = { ...parseIsoDate(choice.date)!, ...clock }
    const { place, utcOffsetMinutes } = request.birth
    const at = (typeof utcOffsetMinutes === "number" ? fixedOffsetToUtc(wall, utcOffsetMinutes) : zonedTimeToUtc(wall, place.timezone).utc).getTime()
    if (at < Date.parse(result.window.start.utc) || at > Date.parse(result.window.end.utc)) throw new RectificationError("Choose a time inside the range that was searched.", 400)
    row = { confirmed_date: choice.date, confirmed_time: [clock.hour, clock.minute, clock.second].map((n) => String(n).padStart(2, "0")).join(":"), confirmed_at: new Date().toISOString() }
  }
  const { data, error } = await createSupabaseAdminClient().from("rectification_reports").update(row).eq("id", id).eq("user_id", user.id).select(LIST).maybeSingle()
  if (error || !data) throw new RectificationError(DOWN, 503)
  return saved(data as Row)
}

/** Shared by the routes: other sites and floods are refused, guests too, answers are never cached, and errors say what to do. */
export async function answer(request: Request, heavy: boolean, work: () => Promise<unknown>): Promise<NextResponse> {
  if (request.method !== "GET" && !fromThisSite(request)) return jsonError("Not allowed.", 403)
  try {
    const user = await member()
    const busy = tooMany(request, heavy ? "rectification" : "calculation", user.id)
    if (busy) return busy
    const result = await work()
    return result instanceof NextResponse ? result : NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof RectificationError) return jsonError(error.message, error.status)
    if (error instanceof AstroError || error instanceof RangeError) return jsonError(error.message, 400)
    console.error("[rectification]", error instanceof Error ? error.name : "unknown error")
    return jsonError("Something went wrong. Please try again.", 500)
  }
}
