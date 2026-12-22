import { readFileSync } from "node:fs"
import { PDFDocument } from "pdf-lib"
import { expect, it } from "vitest"
import { BUILT_IN } from "../content"
import { areaNumbers, origins, weights } from "../figures"
import { plain, reportPdf, type Assets } from "../pdf"
import { buildReport } from "../report"

const file = (name: string) => new Uint8Array(readFileSync(`public/fonts/report/${name}`))
const assets: Assets = { body: file("inter-regular.ttf"), bold: file("inter-semibold.ttf"), serif: file("playfair-semibold.ttf"), logo: file("logo.png") }

it("makes a PDF of several pages for ordinary and extreme grids, also with a name the fonts can't write", async () => {
  for (const [date, name, method] of [["1988-06-23", undefined, "date-only"], ["1911-11-11", "आशा", "with-driver-conductor"], ["2000-01-01", "Zoë", "with-driver-conductor"]] as const) {
    const pages = (await PDFDocument.load(await reportPdf(buildReport(date, method, BUILT_IN), assets, name))).getPageCount()
    expect(pages).toBeGreaterThan(5)
    expect(pages).toBeLessThan(24)
  }
})
it("changes nothing in the report's own text, which must all be writable", () => {
  expect(plain(JSON.stringify(BUILT_IN))).toBe(JSON.stringify(BUILT_IN))
})
it("draws charts from the counted grid only", () => {
  // 23/06/1988: digits 2 3 6 1 9 8 8, Driver 5, Conductor 1.
  const report = buildReport("1988-06-23", "with-driver-conductor", BUILT_IN)
  const from = origins(report.result)
  expect([from[1], from[5], from[8], from[4]]).toEqual([{ date: 1, added: 1 }, { date: 0, added: 1 }, { date: 2, added: 0 }, { date: 0, added: 0 }])
  expect(weights(report).slice(0, 3).map((w) => w.total)).toEqual([2, 2, 5])
  expect(areaNumbers(report)).toHaveLength(5)
  for (const a of areaNumbers(report)) for (const x of a.numbers) expect(x.count).toBe(report.result.counts[x.n])
})
