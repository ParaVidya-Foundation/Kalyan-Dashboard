import "server-only"
import { createHash, randomUUID } from "node:crypto"
import sharp from "sharp"
import { createSupabaseAdminClient } from "../admin"
import { asServer, asUser, ResearchError } from "./db"
import { BadPdfError, openPaper } from "./pdf"

/**
 * Files in the private `research` bucket. Only this module touches it, with the secret key, and
 * only after the database has said, for the signed-in user, that they may.
 *
 *   uploads/<version>/<part>     parts of an upload, deleted once put together
 *   papers/<version>/original.pdf
 *   papers/<version>/<page>.webp
 *   extras/<paper>/<random>
 */
const BUCKET = "research"
/** Vercel refuses request bodies over 4.5 MB, so PDFs arrive in parts. */
export const PART_BYTES = 3 * 1024 * 1024
export const MAX_EXTRA_BYTES = 4 * 1024 * 1024
/** Time to spend on pages in one request; the browser asks again until the paper is done. */
const WORK_MS = 12_000

type Version = { id: string; paper: string; status: "uploading" | "processing" | "ready" | "failed"; error: string | null; pages: number | null; done: number; maxMb: number; maxPages: number }
export type Progress = { status: Version["status"]; pages: number | null; done: number; error: string | null }

const bucket = () => createSupabaseAdminClient().storage.from(BUCKET)
const gone = () => new ResearchError("This upload wasn't found.", 404)
const down = (what: string, error: unknown) => {
  console.error("[research]", what, error)
  return new ResearchError("The file could not be stored. Please try again.", 503)
}

async function own(id: string): Promise<Version> {
  const version = await asUser<Version | null>("research_version_mine", { p_version: id })
  if (!version) throw gone()
  return version
}
async function put(path: string, body: Uint8Array, contentType: string) {
  const { error } = await bucket().upload(path, body, { contentType, upsert: true })
  if (error) throw down("upload", error)
}
export async function readFile(path: string): Promise<Blob> {
  const { data, error } = await bucket().download(path)
  if (error || !data) throw down("download", error)
  return data
}
async function change(id: string, values: object) {
  const { error } = await createSupabaseAdminClient().from("research_versions" as never).update(values as never).eq("id", id)
  if (error) throw down("version", error)
}
async function fail(id: string, message: string, path?: string): Promise<Progress> {
  if (path) await bucket().remove([path])
  await change(id, { status: "failed", error: message, ...(path ? { original_path: null } : {}) })
  return { status: "failed", pages: null, done: 0, error: message }
}

export async function putPart(versionId: string, part: number, bytes: Uint8Array) {
  const version = await own(versionId)
  if (version.status !== "uploading") throw new ResearchError("This upload is already finished.", 409)
  if (!Number.isInteger(part) || part < 0 || part >= Math.ceil((version.maxMb * 1024 * 1024) / PART_BYTES)) throw new ResearchError(`The PDF can have up to ${version.maxMb} MB.`, 413)
  await put(`uploads/${versionId}/${part}`, bytes, "application/octet-stream")
}

/** Put the parts together, check and scan the file, and store it. */
export async function finishUpload(versionId: string, parts: number): Promise<Progress> {
  const version = await own(versionId)
  if (version.status !== "uploading") throw new ResearchError("This upload is already finished.", 409)
  const max = version.maxMb * 1024 * 1024
  if (parts < 1 || parts > Math.ceil(max / PART_BYTES)) throw new ResearchError(`The PDF can have up to ${version.maxMb} MB.`, 413)
  const names = Array.from({ length: parts }, (_, i) => `uploads/${versionId}/${i}`)
  const bytes = Buffer.concat(await Promise.all(names.map(async (n) => Buffer.from(await (await readFile(n)).arrayBuffer()))))
  await bucket().remove(names)
  if (bytes.length > max) return fail(versionId, `The PDF can have up to ${version.maxMb} MB.`)

  let pages: number
  try {
    const pdf = await openPaper(bytes, version.maxPages)
    pages = pdf.pageCount
    await pdf.close()
  } catch (error) {
    if (error instanceof BadPdfError) return fail(versionId, error.message)
    throw error
  }
  const scan = await scanFile(bytes)
  if (scan === "infected") {
    await change(versionId, { scan })
    return fail(versionId, "The malware scanner refused this file.")
  }
  const path = `papers/${versionId}/original.pdf`
  await put(path, bytes, "application/pdf")
  await change(versionId, { status: "processing", original_path: path, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length, page_count: pages, pages_done: 0, scan })
  return { status: "processing", pages, done: 0, error: null }
}

/** Draw some more pages. Safe to call again after a stop: finished pages are skipped. */
export async function processPages(versionId: string, until = Date.now() + WORK_MS): Promise<Progress> {
  const version = await own(versionId)
  if (version.status !== "processing") return { status: version.status, pages: version.pages, done: version.done, error: version.error }
  const db = createSupabaseAdminClient()
  const pagesTable = () => db.from("research_pages" as never)
  const have = await pagesTable().select("page_no").eq("version_id", versionId)
  if (have.error) throw down("pages", have.error)
  const done = new Set((have.data as { page_no: number }[]).map((p) => p.page_no))
  const path = `papers/${versionId}/original.pdf`
  const total = version.pages ?? 0
  const pdf = await openPaper(new Uint8Array(await (await readFile(path)).arrayBuffer()), version.maxPages)
  try {
    for (let n = 1; n <= total && Date.now() < until; n++) {
      if (done.has(n)) continue
      const { image, text, width, height } = await pdf.page(n)
      await put(`papers/${versionId}/${n}.webp`, image, "image/webp")
      const { error } = await pagesTable().insert({ version_id: versionId, page_no: n, text, width, height } as never)
      // 23505: another request drew the same page a moment ago.
      if (error && error.code !== "23505") throw down("page", error)
      done.add(n)
    }
  } catch (error) {
    if (error instanceof BadPdfError) return fail(versionId, error.message, path)
    throw error
  } finally {
    await pdf.close()
  }
  await change(versionId, { pages_done: done.size })
  if (done.size < total) return { status: "processing", pages: total, done: done.size, error: null }
  await asServer("research_version_ready", { p_version: versionId })
  return { status: "ready", pages: total, done: total, error: null }
}

/**
 * Optional malware scanner: an HTTP service run by the owner (docs/research-platform.md), never a
 * public one, because these files are private. It answers 200 for a clean file and 406 for an
 * infected one. Anything else counts as "not scanned".
 */
async function scanFile(bytes: Uint8Array): Promise<"none" | "clean" | "infected"> {
  const url = process.env.RESEARCH_SCAN_URL
  if (!url) return "none"
  const form = new FormData()
  form.append("file", new Blob([new Uint8Array(bytes)]), "file")
  try {
    const response = await fetch(url, {
      method: "POST", body: form, redirect: "error", signal: AbortSignal.timeout(25_000),
      headers: process.env.RESEARCH_SCAN_TOKEN ? { Authorization: `Bearer ${process.env.RESEARCH_SCAN_TOKEN}` } : {},
    })
    if (response.status === 200) return "clean"
    if (response.status === 406) return "infected"
    console.error("[research] scanner answered", response.status)
  } catch (error) {
    console.error("[research] scanner unreachable", error instanceof Error ? error.name : error)
  }
  return "none"
}

// ---------------------------------------------------------------- supplementary files
const TEXT_TYPES: Record<string, string> = { csv: "text/csv", txt: "text/plain", json: "application/json" }

export async function addSupplement(paperId: string, title: string, filename: string, bytes: Uint8Array) {
  await asUser("research_supplement_allowed", { p_paper: paperId })
  const extension = filename.split(".").at(-1)?.toLowerCase() ?? ""
  const stem = filename.replace(/\.[^.]*$/, "").replace(/[^A-Za-z0-9._ -]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").slice(0, 80) || "file"
  let [body, mime, name] = [bytes, TEXT_TYPES[extension], `${stem}.${extension}`]
  if (mime) {
    let text: string
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
      if (text.includes("\u0000")) throw new Error("binary")
      if (extension === "json") JSON.parse(text)
    } catch {
      throw new ResearchError(`This is not a valid ${extension.toUpperCase()} file in UTF-8.`, 415)
    }
  } else if (["png", "jpg", "jpeg", "webp"].includes(extension)) {
    // Decoding and encoding again drops hidden data such as the place a photo was taken.
    const image = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().webp({ quality: 88 }).toBuffer().catch(() => null)
    if (!image) throw new ResearchError("This picture can't be read.", 415)
    ;[body, mime, name] = [image, "image/webp", `${stem}.webp`]
  } else throw new ResearchError("Supplementary files can be CSV, TXT, JSON, PNG, JPEG or WebP.", 415)
  if ((await scanFile(body)) === "infected") throw new ResearchError("The malware scanner refused this file.", 415)

  const path = `extras/${paperId}/${randomUUID()}`
  await put(path, body, mime)
  const { error } = await createSupabaseAdminClient().from("research_supplements" as never)
    .insert({ paper_id: paperId, title: title.trim().slice(0, 200) || name, filename: name, path, mime, bytes: body.length, sha256: createHash("sha256").update(body).digest("hex") } as never)
  if (error) {
    await bucket().remove([path])
    throw down("supplement", error)
  }
}

export async function removeSupplement(id: string) {
  const path = await asUser<string>("research_supplement_remove", { p_id: id })
  await bucket().remove([path])
}

// ---------------------------------------------------------------- reading
export type PageAnswer =
  | { allow: true; version: string; page: number; text: string; width: number; height: number }
  | { allow: false; reason: "sign-in" | "account" | "missing" }

export const readPage = (paper: string, page: number, version: string | null, no: number | null) =>
  asUser<PageAnswer>("research_page", { p_paper: paper, p_page: page, p_version: version, p_no: no })

/** Call only with a version and page that `readPage` has just allowed. */
export const pagePicture = (answer: Extract<PageAnswer, { allow: true }>) => readFile(`papers/${answer.version}/${answer.page}.webp`)
