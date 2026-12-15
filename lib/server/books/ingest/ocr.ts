import "server-only"
import { createRequire } from "node:module"
import { availableParallelism } from "node:os"
import path from "node:path"

/**
 * OCR for scanned pages with Tesseract (Apache-2.0), running locally in worker threads. English
 * only: the language data ships as an npm package, so nothing is downloaded while processing.
 */
export const OCR_WORKERS = Math.max(1, Math.min(6, availableParallelism() - 2))
const PAGE_TIMEOUT = 180_000

export type Ocr = { read(image: Buffer): Promise<{ text: string; confidence: number }>; close(): Promise<void> }

type Block = { paragraphs: { lines: { words: { text: string; confidence: number }[] }[] }[] }

/**
 * Lines and paragraphs as text, without the specks that bindings, stains and page edges leave at
 * the ends of lines. Only symbols and doubtful one or two letter pieces go: a misread word stays.
 */
export function tidy(blocks: Block[] | null): string | null {
  if (!blocks) return null
  const isSpeck = (w: { text: string; confidence: number }) => !/[\p{L}\p{N}]/u.test(w.text) || (w.text.length < 3 && w.confidence < 50)
  return blocks
    .flatMap((b) => b.paragraphs)
    .map((p) =>
      p.lines
        .flatMap(({ words }) => {
          const first = words.findIndex((w) => !isSpeck(w))
          return first < 0 ? [] : [words.slice(first, words.findLastIndex((w) => !isSpeck(w)) + 1).map((w) => w.text).join(" ")]
        })
        .join("\n"),
    )
    .filter(Boolean)
    .join("\n\n")
}

export async function startOcr(): Promise<Ocr> {
  const { createScheduler, createWorker } = await import("tesseract.js")
  const langPath = path.join(path.dirname(createRequire(import.meta.url).resolve("@tesseract.js-data/eng/package.json")), "4.0.0")
  const scheduler = createScheduler()
  await Promise.all(
    Array.from({ length: OCR_WORKERS }, async () => {
      scheduler.addWorker(await createWorker("eng", 1, { langPath, gzip: true, cacheMethod: "none", errorHandler: (e) => console.error("[books] OCR", e) }))
    }),
  )
  return {
    async read(image) {
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("OCR took longer than three minutes for one page.")), PAGE_TIMEOUT)
      })
      try {
        const { data } = await Promise.race([scheduler.addJob("recognize", image, {}, { text: true, blocks: true }), late])
        return { text: tidy(data.blocks) ?? data.text, confidence: data.confidence }
      } finally {
        clearTimeout(timer)
      }
    },
    close: async () => void (await scheduler.terminate()),
  }
}
