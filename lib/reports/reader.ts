import type { PDFDocumentLoadingTask } from "pdfjs-dist"

/** Opens a PDF with pdf.js, for the preview and for the check. The older build, which also runs in browsers that are a few years old. Its worker is loaded once. */
export async function readPdf(bytes: Uint8Array): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  pdfjs.GlobalWorkerOptions.workerPort ??= new Worker(new URL("./reader-worker.ts", import.meta.url), { type: "module" })
  // pdf.js takes the bytes over, so it gets a copy.
  return pdfjs.getDocument({ data: bytes.slice() })
}
