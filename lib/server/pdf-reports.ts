import "server-only"
import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError } from "@/lib/api-helpers"
import { birthInputSchema, chartOptionsSchema } from "@/lib/astro/schema"
import { ENGINE_VERSION } from "@/lib/astro/version"
import { REPORT_KINDS, REPORTS_VERSION, isReportKind, type ReportKind } from "@/lib/reports/catalog"
import type { MadeReport } from "@/lib/reports/client"
import { createSupabaseAdminClient } from "./admin"
import type { Json } from "./database.types"
import { fromThisSite } from "./origin"
import { recordBirthConsent } from "./profile-data"
import { tooMany } from "./rate-limit"
import { getSessionUser } from "./session"
import { createSupabaseServerClient } from "./supabase"

/**
 * The history of the PDF Report Centre (supabase/migrations/20270107100000_pdf_reports.sql). It holds birth details:
 * it is read by its owner only, and nothing of it is ever logged. The PDF files never come here.
 */
class PdfReportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
const DOWN = "Your report history isn't available at the moment."
const GONE = "This report isn't in your history."

export const keepSchema = z
  .strictObject({
    kinds: z.array(z.enum(REPORT_KINDS)).min(1).max(REPORT_KINDS.length).transform((k) => REPORT_KINDS.filter((x) => k.includes(x))),
    input: birthInputSchema,
    options: chartOptionsSchema,
    partner: birthInputSchema.optional(),
    pages: z.number().int().min(1).max(1000),
  })
  .refine((r) => r.kinds.includes("match") === !!r.partner, "Match making needs two people.")

type Row = { id: string; kinds: string[]; input: Json; options: Json; partner: Json | null; engine_version: string; reports_version: string; pages: number; created_at: string }
const LIST = "id, kinds, input, options, partner, engine_version, reports_version, pages, created_at"
const made = (r: Row): MadeReport => ({
  id: r.id,
  kinds: r.kinds.filter(isReportKind) as ReportKind[],
  input: r.input as unknown as MadeReport["input"],
  options: r.options as unknown as MadeReport["options"],
  partner: r.partner as unknown as MadeReport["partner"],
  pages: r.pages,
  madeAt: r.created_at,
  current: r.engine_version === ENGINE_VERSION && r.reports_version === REPORTS_VERSION,
})

async function member() {
  const user = await getSessionUser()
  if (user?.status !== "active") throw new PdfReportError("Please sign in first.", 401)
  return user
}

/** These run as the person themself, so Row-Level Security limits them to their own rows. */
export async function listPdfReports(): Promise<MadeReport[]> {
  await member()
  const { data, error } = await (await createSupabaseServerClient()).from("pdf_reports").select(LIST).order("created_at", { ascending: false }).limit(60)
  if (error) throw new PdfReportError(DOWN, 503)
  return (data as Row[]).map(made)
}
export async function keepPdfReport({ kinds, input, options, partner, pages }: z.output<typeof keepSchema>): Promise<MadeReport> {
  const user = await member()
  // The page says that making a report keeps these birth details, as Kundli Cloud does for a kundli.
  if (!(await recordBirthConsent())) throw new PdfReportError(DOWN, 503)
  const { data, error } = await createSupabaseAdminClient().from("pdf_reports")
    .insert({ user_id: user.id, kinds, input: input as unknown as Json, options: (options ?? {}) as Json, partner: (partner ?? null) as unknown as Json, pages, engine_version: ENGINE_VERSION, reports_version: REPORTS_VERSION })
    .select(LIST).single()
  if (error) throw new PdfReportError(DOWN, 503)
  return made(data as Row)
}
const uuid = z.uuid()
export async function deletePdfReport(id: string): Promise<void> {
  await member()
  if (!uuid.safeParse(id).success) throw new PdfReportError(GONE, 404)
  const { data, error } = await (await createSupabaseServerClient()).from("pdf_reports").delete().eq("id", id).select("id")
  if (error) throw new PdfReportError(DOWN, 503)
  if (!data?.length) throw new PdfReportError(GONE, 404)
}

/** Shared by the routes: other sites, floods and guests are refused, answers are never cached, and errors say what to do. */
export async function answer(request: Request, work: () => Promise<unknown>): Promise<NextResponse> {
  if (request.method !== "GET" && !fromThisSite(request)) return jsonError("Not allowed.", 403)
  try {
    const user = await member()
    const busy = tooMany(request, "calculation", user.id)
    if (busy) return busy
    const result = await work()
    return result instanceof NextResponse ? result : NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof PdfReportError) return jsonError(error.message, error.status)
    console.error("[pdf-reports]", error instanceof Error ? error.name : "unknown error")
    return jsonError("Something went wrong. Please try again.", 500)
  }
}
