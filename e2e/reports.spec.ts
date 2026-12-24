import { readFileSync } from "node:fs"
import { expect, type Page } from "@playwright/test"
import { PDFDocument } from "pdf-lib"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

/** The PDF Report Centre with a real chart: choose, make, preview, download, history. All people are made up. */
const shot = async (p: Page, name: string, fullPage = false) => {
  if (process.env.E2E_SHOTS) await p.screenshot({ path: `${process.env.E2E_SHOTS}/reports-${name}.png`, fullPage })
}
const download = async (p: Page, click: () => Promise<void>) => {
  const [d] = await Promise.all([p.waitForEvent("download"), click()])
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }
}

test("reports are made, previewed, downloaded and kept in a private history", async ({ page: p }) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  p.on("pageerror", (e) => errors.push(e.message))
  p.on("console", (m) => m.type() === "error" && /Content Security|Refused/.test(m.text()) && errors.push(m.text()))
  const sent: string[] = []
  p.on("request", (r) => r.method() === "POST" && r.url().endsWith("/api/reports") && sent.push(r.postData() ?? ""))

  await p.goto("/login")
  await p.getByLabel(/^e-?mail/i).first().fill(PEOPLE.ana[0])
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await p.locator("form").getByRole("button", { name: /^(sign|log) in$/i }).click()
  await expect(p).not.toHaveURL(/login/, { timeout: 30_000 })
  await p.evaluate(async () => {
    const make = async (id: string, name: string, gender: string, date: string) => {
      const r = await fetch("/api/kundli/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, gender, date, time: "14:20", place: { name: "Pune, Maharashtra, India", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" } }) })
      return { id, chart: await r.json(), savedAt: new Date().toISOString(), tags: [] }
    }
    const savedCharts = [await make("x", "Ana Example", "female", "1988-06-23"), await make("y", "Ben Example", "male", "1985-03-09")]
    localStorage.setItem("kalyan-kundli", JSON.stringify({ version: 2, state: { currentId: "x", savedCharts } }))
  })
  await p.goto("/ai/pdf")
  await expect(p.getByRole("main").getByText("Ana Example").first()).toBeVisible()
  await expect(p.getByText("Reports you make will be listed here.")).toBeVisible()
  const panel = p.getByRole("complementary", { name: "Your report" })
  const box = (name: RegExp) => p.getByRole("checkbox", { name })
  await expect(box(/^Full Astrology Report/)).toBeChecked()

  await test.step("every size fits", async () => {
    for (const [w, h] of [[1440, 900], [1180, 760], [820, 1100], [390, 844], [320, 640]]) {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(500)
      expect.soft(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${w}`).toBeLessThanOrEqual(0)
      // Nothing of the app lies over the button.
      expect.soft(await panel.getByRole("button", { name: "Create report" }).evaluate((b) => { const r = b.getBoundingClientRect(); return [0.08, 0.5, 0.92].every((k) => b.contains(document.elementFromPoint(r.x + r.width * k, r.y + r.height / 2))) }), `button at ${w}`).toBe(true)
      await shot(p, `${w}`)
    }
    await p.setViewportSize({ width: 1440, height: 900 })
  })

  await test.step("the full report", async () => {
    await panel.getByRole("button", { name: "Create report" }).click()
    await expect(panel.getByRole("button", { name: "Download" })).toBeVisible({ timeout: 60_000 })
    const file = await download(p, () => panel.getByRole("button", { name: "Download" }).click())
    expect(file.name).toBe("Kalyan-Full-Astrology-Report-Ana-Example.pdf")
    await expect(panel.getByText(/\d+ pages, \d+ KB, checked/)).toBeVisible()
    expect(file.bytes.length).toBeLessThan(700_000)
    const pdf = await PDFDocument.load(file.bytes)
    expect(pdf.getPageCount()).toBeGreaterThan(35)
    // Birth details and the kind of report are sent, never the file.
    expect(sent).toHaveLength(1)
    expect(Object.keys(JSON.parse(sent[0])).sort()).toEqual(["input", "kinds", "options", "pages"])
  })

  await test.step("the preview", async () => {
    await panel.getByRole("listitem").getByRole("button", { name: "Preview" }).click()
    const dialog = p.getByRole("dialog")
    await expect(dialog.getByRole("img", { name: "Page 1", exact: true })).toHaveClass(/opacity-100/, { timeout: 30_000 })
    await shot(p, "preview")
    await dialog.getByRole("button", { name: /^Planet strength/ }).click()
    await expect(dialog.getByRole("button", { name: /^Planet strength/ })).toHaveAttribute("aria-current", "true")
    await p.waitForTimeout(900)
    await shot(p, "preview-chapter")
    expect(await dialog.locator("canvas").count()).toBeLessThan(9)
    await dialog.getByRole("button", { name: "Close" }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step("another language: preview first, then create", async () => {
    await panel.getByLabel("Report language").selectOption("hi-IN")
    await panel.getByRole("button", { name: "Preview" }).first().click()
    const dialog = p.getByRole("dialog")
    await expect(dialog.getByRole("button", { name: /^ग्रह/ }).first()).toBeVisible({ timeout: 60_000 })
    await shot(p, "preview-hindi")
    // A preview saves nothing.
    expect(sent).toHaveLength(1)
    await dialog.getByLabel("Report language").selectOption("ta-IN")
    await expect(dialog.getByRole("button", { name: /^கிரக/ }).first()).toBeVisible({ timeout: 60_000 })
    await dialog.getByRole("button", { name: "Create report" }).click()
    await expect(dialog).toBeHidden()
    const file = await download(p, () => panel.getByRole("button", { name: "Download" }).click({ timeout: 60_000 }))
    expect(file.name).toBe("Kalyan-Full-Astrology-Report-Ana-Example-Tamil.pdf")
    expect(sent).toHaveLength(2)
    await panel.getByLabel("Report language").selectOption("en")
  })

  await test.step("two reports, as separate files", async () => {
    await p.locator("label", { hasText: "Career Report" }).click()
    await expect(box(/^Full Astrology Report/)).not.toBeChecked()
    await p.locator("label", { hasText: "Lo Shu Grid Report" }).click()
    await panel.getByRole("radio", { name: "Separate PDFs" }).click()
    await panel.getByRole("button", { name: "Create reports" }).click()
    await expect(panel.getByRole("button", { name: "Download" })).toHaveCount(2, { timeout: 60_000 })
    await shot(p, "ready")
    await panel.getByRole("button", { name: "Close" }).click()
    await expect(panel.getByRole("button", { name: "Download" })).toHaveCount(0)
  })

  await test.step("the history", async () => {
    await p.reload()
    const history = p.getByRole("region", { name: "Report history" })
    await expect(history.getByRole("listitem")).toHaveCount(4)
    const again = await download(p, () => history.getByRole("button", { name: "Download: Career Report" }).click())
    expect(again.name).toBe("Kalyan-Career-Report-Ana-Example.pdf")
    expect((await PDFDocument.load(again.bytes)).getPageCount()).toBeGreaterThan(5)
    await history.getByRole("button", { name: "Delete: Career Report" }).click()
    await history.getByRole("button", { name: "Delete", exact: true }).click()
    await expect(history.getByRole("listitem")).toHaveCount(3)
    await shot(p, "history", true)
  })

  await test.step("match making, with a second person", async () => {
    await p.locator("label", { hasText: "Full Astrology Report" }).click()
    await p.locator("label", { hasText: "Match Making Report" }).click()
    await expect(panel.getByRole("button", { name: "Create report" })).toBeDisabled()
    await panel.getByRole("button", { name: "Choose the second person" }).click()
    await p.getByRole("dialog").getByRole("button", { name: /Ben Example/ }).first().click()
    await panel.getByRole("button", { name: "Create report" }).click()
    const file = await download(p, () => panel.getByRole("button", { name: "Download" }).click({ timeout: 60_000 }))
    expect((await PDFDocument.load(file.bytes)).getPageCount()).toBeGreaterThan(7)
    await p.locator("label", { hasText: "Match Making Report" }).click()
    await p.locator("label", { hasText: "Career Report" }).click()
  })

  await test.step("a failed calculation says so, and can be tried again", async () => {
    await p.route("**/api/predictive", (r) => r.abort())
    await panel.getByRole("button", { name: "Create report" }).click()
    await expect(panel.getByRole("alert")).toContainText("The report couldn't be made.")
    await p.unroute("**/api/predictive")
    await panel.getByRole("button", { name: "Create report" }).click()
    await expect(panel.getByRole("button", { name: "Download" })).toBeVisible({ timeout: 60_000 })
  })
  expect(errors).toEqual([])
})

test("a guest is told how to begin", async ({ page: p }) => {
  await p.goto("/ai/pdf")
  await expect(p.getByText("No kundli chosen")).toBeVisible()
  await expect(p.getByRole("button", { name: "Create report" })).toBeDisabled()
  await expect(p.getByRole("region", { name: "Report history" }).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=/ai/pdf")
})
