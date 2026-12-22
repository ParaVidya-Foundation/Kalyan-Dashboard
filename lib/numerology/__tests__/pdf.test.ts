import { PDFDocument } from "pdf-lib"
import { expect, it } from "vitest"
import { BUILT_IN } from "../content"
import { plain, reportPdf } from "../pdf"
import { buildReport } from "../report"

it("makes a PDF of several pages for ordinary and extreme grids, also with a name the fonts can't write", async () => {
  for (const [date, name] of [["1988-06-23", undefined], ["1911-11-11", "आशा"], ["2000-01-01", "Zoë"]] as const) {
    const pages = (await PDFDocument.load(await reportPdf(buildReport(date, "date-only", BUILT_IN), name))).getPageCount()
    expect(pages).toBeGreaterThan(4)
    expect(pages).toBeLessThan(20)
  }
})
it("changes nothing in the report's own text, which must all be writable", () => {
  expect(plain(JSON.stringify(BUILT_IN))).toBe(JSON.stringify(BUILT_IN))
})
