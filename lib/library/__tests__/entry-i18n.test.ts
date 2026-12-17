import { describe, expect, it } from "vitest"
import { LIBRARY } from "@/lib/library"
import { TRANSLATED_ENTRY_LOCALES, loadEntryTexts } from "@/lib/library/i18n"

const SCRIPT: Record<string, RegExp> = {
  "hi-IN": /[\u0900-\u097F]/, "mr-IN": /[\u0900-\u097F]/, "bn-IN": /[\u0980-\u09FF]/, "te-IN": /[\u0C00-\u0C7F]/, "ta-IN": /[\u0B80-\u0BFF]/,
}
const LATIN = /[A-Za-z]{3,}/

describe("translated entry summaries", () => {
  for (const locale of TRANSLATED_ENTRY_LOCALES) {
    it(`${locale}: keys are real entries, written in the language's own script`, async () => {
      const texts = await loadEntryTexts(locale)!
      expect(Object.keys(texts).length).toBeGreaterThan(0)
      for (const [slug, t] of Object.entries(texts)) {
        expect(LIBRARY.bySlug.has(slug), slug).toBe(true)
        for (const v of [t.term, t.english, t.short]) {
          if (!v) continue
          expect(SCRIPT[locale].test(v), `${slug}: ${v}`).toBe(true)
          expect(LATIN.test(v.replace(/\bD\d+\b/g, "")), `${slug}: ${v}`).toBe(false)
        }
      }
    })
  }
})
