import { expect } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

/** The Kundli dashboard with a real chart, on small laptops above all: enough room for the page, whole rows of tiles, nothing cut off. */
const SIZES: [number, number][] = [[1024, 640], [1152, 720], [1280, 640], [1366, 768], [1440, 800], [1536, 730], [1920, 950], [820, 1100], [390, 844], [320, 640]]

test("the dashboard fits every screen", async ({ page: p }) => {
  test.setTimeout(150_000)
  await p.goto("/login")
  await p.getByLabel(/^e-?mail/i).first().fill(PEOPLE.ana[0])
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await p.locator("form").getByRole("button", { name: /^(sign|log) in$/i }).click()
  await expect(p).not.toHaveURL(/login/, { timeout: 30_000 })
  await p.evaluate(async () => {
    const r = await fetch("/api/kundli/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Ana Example", gender: "female", date: "1988-06-23", time: "06:15", place: { name: "Pune, Maharashtra, India", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" } }) })
    localStorage.setItem("kalyan-kundli", JSON.stringify({ version: 2, state: { currentId: "x", savedCharts: [{ id: "x", chart: await r.json(), savedAt: new Date().toISOString(), tags: [] }] } }))
  })
  await p.goto("/dashboard")
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible()
  for (const [w, h] of SIZES)
    await test.step(`${w} × ${h}`, async () => {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(700)
      const at = await p.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)) }
        const page = document.querySelector("h1")!.closest(".max-w-7xl")!, right = page.getBoundingClientRect().right
        const parts = [...page.querySelectorAll("*")].filter((e) => !e.closest("svg") && e.getBoundingClientRect().width > 1)
        const columns = (link: string) => { const first = page.querySelector(`ul a[href="${link}"]`)!; const ul = first.closest("ul")!; return getComputedStyle(ul).gridTemplateColumns.split(" ").length }
        const cut = (e: Element) => e.scrollWidth > e.clientWidth + 1 && !/absolute|inline/.test(getComputedStyle(e).position + getComputedStyle(e).display) && !/truncate|overflow-x-auto/.test(e.className.toString())
        const panels = ["House support", "Planet strength"].map((t) => [...page.querySelectorAll("h2,h3,p")].find((e) => e.textContent === t)!.getBoundingClientRect().y)
        const found = { over: document.documentElement.scrollWidth - innerWidth, room: page.getBoundingClientRect().width, out: parts.filter((e) => e.getBoundingClientRect().right > right + 1).map((e) => e.textContent?.slice(0, 40)), cut: parts.filter(cut).map((e) => `${e.className.toString().slice(0, 60)}|${e.textContent?.slice(0, 40)}`), tiles: columns("/dasha"), stacked: panels[1] > panels[0] }
        scrollTo(0, 0)
        return found
      })
      if (process.env.E2E_SHOTS) await p.screenshot({ path: `${process.env.E2E_SHOTS}/dash-${w}.png`, fullPage: true })
      expect.soft(at.over, "sideways scrolling").toBeLessThanOrEqual(0)
      expect.soft([at.out, at.cut]).toEqual([[], []])
      if (w >= 1024) expect.soft([at.room > 800, at.tiles, at.stacked]).toEqual([true, 5, true])
    })
})
