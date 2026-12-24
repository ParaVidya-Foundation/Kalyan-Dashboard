import type { BirthChart, BirthInput, ChartOptions } from "@/lib/astro/types"
import type { Locale } from "@/lib/i18n/config"
import { buildReport } from "@/lib/numerology/report"
import { chartService } from "@/lib/services/chart-service"
import { request } from "@/lib/services/http"
import { matchingService } from "@/lib/services/matching-service"
import { predictiveService } from "@/lib/services/predictive-service"
import type { ReportData } from "./chapters"
import { isTurned, type ReportKind } from "./catalog"
import type { ReportDoc } from "./doc"

/** What a report is made from. Kept in the history, so that the same report can be made again. */
export type ReportOrder = { kinds: ReportKind[]; input: BirthInput; options?: ChartOptions; partner?: BirthInput | null }
/** One line of the history. `current` is false when the rules or the engine have changed since. */
export type MadeReport = Omit<ReportOrder, "partner"> & { id: string; partner: BirthInput | null; pages: number; madeAt: string; current: boolean }
/**
 * `checked` is false when this browser could not run the check; a file that fails it is never handed out. `doc` is the report as it
 * was written, in English: another language is made from it without calculating again. `untranslated` counts texts that stayed English.
 */
export type FinishedReport = { bytes: Uint8Array; pages: number; checked: boolean; fileName: string; order: ReportOrder; at: Date; locale: Locale; untranslated: number; doc: ReportDoc }
export type Stage = "chart" | "readings" | "pages" | "check" | "done"
export type Progress = { stage: Stage; share: number }

const YEAR_MS = 365.25 * 86_400_000

/** Calculates what the chosen reports need, and nothing else. */
async function collect(order: ReportOrder, now: Date, known: BirthChart | null, needs: ReadonlySet<string>): Promise<ReportData> {
  const { input, options } = order
  const fixed = Math.abs(Date.now() - now.getTime()) > 60_000
  const year = now.getUTCFullYear()
  const [chart, transits, predictions, solar, content, match, partner] = await Promise.all([
    known ?? chartService.generate(input, options),
    needs.has("transits") ? predictiveService.transits(input, options, fixed ? now : undefined) : undefined,
    needs.has("predictions") ? predictiveService.predictions(input, options, { from: now, to: new Date(now.getTime() + 20 * YEAR_MS) }) : undefined,
    // The year that is running: before this year's solar return it is still the last one.
    needs.has("year") ? predictiveService.varshaphala(input, year, options).then((y) => (Date.parse(y.pravesh) > now.getTime() ? predictiveService.varshaphala(input, year - 1, options) : y)) : undefined,
    needs.has("numbers") ? import("@/lib/numerology/client").then((m) => m.loadContent()) : undefined,
    needs.has("match") && order.partner ? (isTurned(input, order.partner) ? matchingService.match(order.partner, input, options) : matchingService.match(input, order.partner, options)) : undefined,
    needs.has("match") && order.partner ? chartService.generate(order.partner, options) : undefined,
  ])
  // The same method as the Lo Shu page: the date with Driver and Conductor.
  const methods = content?.method.filter((m) => m.enabled)
  const method = methods?.find((m) => m.adds.length === 2) ?? methods?.[0]
  return { chart, now, transits, predictions, year: solar, match, partner, numbers: content && method ? buildReport(input.date, method.id, content) : undefined }
}

export const FAULTY = "The finished report didn't pass its check, so it isn't offered. Please try again."
/** Opens the finished file again and reads every page. A browser that can't do that still gets its report. */
async function check(bytes: Uint8Array, pages: number, chapters: number, onProgress: (share: number) => Promise<void>): Promise<boolean> {
  let task
  let pdf
  try {
    task = await (await import("./reader")).readPdf(bytes)
  } catch {
    return false
  }
  try {
    pdf = await task.promise
  } catch (e) {
    void task.destroy()
    if (e instanceof Error && /InvalidPDF|Format/.test(e.name)) throw new Error(FAULTY)
    return false
  }
  try {
    const { faultsOf } = await import("./check")
    const faults = await faultsOf(pdf, { size: bytes.length, pages, chapters }, onProgress)
    if (faults.length) {
      console.error("Report check:", faults.slice(0, 5).join("; "))
      throw new Error(FAULTY)
    }
    return true
  } finally {
    void task.destroy()
  }
}

/** Accents go, letters of every script stay. */
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").trim().replace(/[\s_-]+/g, "-").slice(0, 60)

/** The languages a report has been made in already, for as long as the report itself is kept. */
const versions = new WeakMap<ReportDoc, Map<Locale, FinishedReport>>()

type Making = { now?: Date; chart?: BirthChart | null; locale?: Locale; /** The same report, made before: only its language changes. */ from?: FinishedReport; onProgress?: (p: Progress) => void; signal?: AbortSignal }
/** Makes the PDF here in the browser. The file is not sent anywhere, and neither is its text for the translation. */
export async function makeReport(order: ReportOrder, { from, now = from?.at ?? new Date(), chart = null, locale = "en", onProgress, signal }: Making = {}): Promise<FinishedReport> {
  const ready = from && versions.get(from.doc)?.get(locale)
  if (ready) return ready
  const stop = () => signal?.throwIfAborted()
  onProgress?.({ stage: "chart", share: 0.05 })
  // The designer is large, so it is loaded only when somebody makes a report.
  const [{ buildDoc, NEEDS }, { drawReport, loadReportAssets }, words] = await Promise.all([import("./build"), import("./pdf"), locale === "en" ? null : import("./language").then(async (m) => (await m.loadReportLanguage(locale), m))])
  stop()
  const names = [order.input, order.partner].flatMap((x) => (x ? [x.name, x.place.name] : []))
  const art = loadReportAssets(names.join(" "), locale === "en" ? undefined : words?.SCRIPT_OF[locale])
  // A failed font is reported below, after the calculation.
  art.catch(() => undefined)
  const original = from?.doc ?? buildDoc(order.kinds, await collect(order, now, chart, new Set(order.kinds.flatMap((k) => NEEDS[k]))))
  stop()
  onProgress?.({ stage: "readings", share: 0.4 })
  const { doc, language, untranslated } = words && locale !== "en" ? words.translateReport(original, locale, names) : { doc: original, language: undefined, untranslated: [] }
  if (untranslated.length) console.warn("Report texts without a translation:", untranslated.length, untranslated.slice(0, 5))
  const assets = await art
  stop()
  let paused = performance.now()
  let pages = 0
  const bytes = await drawReport(doc, assets, async (share, count) => {
    stop()
    pages = count
    onProgress?.({ stage: "pages", share: 0.45 + share * 0.35 })
    // Lets the page draw and answer clicks between chapters.
    if (performance.now() - paused > 40) {
      await new Promise((r) => setTimeout(r))
      paused = performance.now()
    }
  }, language)
  const checked = await check(bytes, pages, doc.chapters.length, async (share) => {
    stop()
    onProgress?.({ stage: "check", share: 0.8 + share * 0.2 })
  })
  stop()
  onProgress?.({ stage: "done", share: 1 })
  // The file keeps its English name, which every device can store, and says the language.
  const spoken = locale === "en" ? "" : (new Intl.DisplayNames(["en"], { type: "language" }).of(locale.split("-")[0]) ?? locale)
  const fileName = `${["Kalyan", slug(original.title), slug(order.input.name), slug(spoken)].filter(Boolean).join("-")}.pdf`
  const file: FinishedReport = { bytes, pages, checked, fileName, order, at: now, locale, untranslated: untranslated.length, doc: original }
  versions.set(original, (versions.get(original) ?? new Map()).set(locale, file))
  return file
}

const PATH = "/api/reports"
export const loadHistory = () => request<{ reports: MadeReport[] }>(PATH, { cache: "no-store" }).then((r) => r.reports)
export const keepInHistory = ({ order, pages }: FinishedReport) =>
  request<{ report: MadeReport }>(PATH, { method: "POST", body: JSON.stringify({ kinds: order.kinds, input: order.input, options: order.options, ...(order.partner && { partner: order.partner }), pages }) }).then((r) => r.report)
export const removeFromHistory = (id: string) => request<{ ok: true }>(`${PATH}/${encodeURIComponent(id)}`, { method: "DELETE" })
