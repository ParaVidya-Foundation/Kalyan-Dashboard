import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { test } from "./test"

/** Addresses that don't exist: the answer's status, the page on every screen, its search and its ways out. */
const TITLE = "This page isn’t on the chart"
const heading = (p: Page) => p.getByRole("heading", { level: 1 }).filter({ hasText: TITLE })
const shot = async (p: Page, name: string) => void (process.env.E2E_SHOTS && (await p.screenshot({ path: `${process.env.E2E_SHOTS}/nf-${name}.png`, fullPage: true })))

test("404 for what doesn't exist, and only for that", async ({ page: p }) => {
  for (const path of ["/no-such-page-x", "/no/such/nested/page", "/research/nope", "/blogs/nope-x", "/research/aiblogs/nope-x", "/charts/d999", "/dasha/vimshotari", "/education/library/nope-x", "/Cart/nope", "/research/posts/nope-x", "/projects/nope-x", "/%E0%A4%95%E0%A5%81%E0%A4%82%E0%A4%A1%E0%A4%B2%E0%A5%80/x"]) {
    const r = await p.goto(path)
    expect.soft([path, r!.status()]).toEqual([path, 404])
    await expect.soft(heading(p), path).toBeVisible()
    // These two name themselves before they look for the entry.
    if (!/posts|projects/.test(path)) await expect.soft(p, path).toHaveTitle(/Page not found/)
    expect.soft(await p.locator('meta[name="robots"], meta[name="googlebot"]').evaluateAll((m) => m.map((x) => x.getAttribute("content")).filter((c) => !c!.includes("noindex"))), path).toEqual([])
  }
  for (const [path, status] of [["/", 200], ["/research", 200], ["/privacy", 200], ["/dashboard", 200]] as const) {
    expect((await p.goto(path))!.status()).toBe(status)
    await expect(heading(p)).toHaveCount(0)
  }
  expect((await p.goto("/education/library/lagna"))!.status()).toBe(200)
  await expect(p.getByRole("heading", { level: 1 })).toContainText("Lagna")
  // Private areas ask to sign in; they don't say whether a page exists.
  await p.goto("/settings/nope")
  await expect(p).toHaveURL(/\/login\?next=/)
})

test("fits every screen and is readable for everybody", async ({ browser }) => {
  for (const [w, h] of [[1920, 950], [1440, 800], [1280, 640], [1024, 768], [820, 1180], [390, 844], [320, 640]])
    for (const path of ["/no-such-page-x", "/dasha/vimshotari"]) {
      const p = await (await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: w === 820 ? "reduce" : "no-preference" })).newPage()
      const errors: string[] = []
      p.on("pageerror", (e) => void errors.push(e.message))
      p.on("console", (m) => void (m.type() === "error" && !/404/.test(m.text()) && errors.push(m.text())))
      await p.addInitScript(() => { (window as any).moved = 0; new PerformanceObserver((l) => l.getEntries().forEach((e: any) => ((window as any).moved += e.value))).observe({ type: "layout-shift", buffered: true }) })
      await p.goto(path)
      await expect(heading(p)).toBeVisible()
      await p.waitForTimeout(2200)
      const at = await p.evaluate(() => {
        const r = document.querySelector("[data-not-found]")!, right = r.getBoundingClientRect().right
        return { over: document.documentElement.scrollWidth - innerWidth, moved: (window as any).moved as number, out: [...r.querySelectorAll("a,button,h1,p,input,li")].filter((e) => !e.closest("[hidden]") && e.getBoundingClientRect().right > right + 1).length, home: document.querySelector("[data-way-home]")!.getBoundingClientRect().bottom, running: document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest?.(".lp") && a.playState === "running").length }
      })
      expect.soft([w, path, at.over <= 0, at.out, errors]).toEqual([w, path, true, 0, []])
      expect.soft(at.moved, `${w} ${path}`).toBeLessThan(0.1)
      expect.soft(at.running > 0).toBe(w !== 820)
      await expect.soft(p.getByRole("button", { name: "Open chatbot" }), "no tool menu or chat").toHaveCount(0)
      if (path === "/no-such-page-x" && (w === 1440 || w === 390)) {
        const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).include("main").analyze()
        expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`)).toEqual([])
      }
      await shot(p, `${path.slice(1, 3)}-${w}`)
      await p.close()
    }
})

test("the search, the suggestion and the ways out work with the keyboard and without reloading", async ({ page: p }) => {
  await p.goto("/privacy")
  await p.goto("/dasha/vimshotari")
  await p.evaluate(() => void ((window as any).same = true))
  await expect(p.locator("[data-not-found]").getByRole("link", { name: "Vimshottari Dasha" })).toBeVisible()
  const box = p.getByRole("combobox", { name: "What were you looking for?" })
  await box.fill("panchang")
  await expect(p.getByRole("option").first()).toContainText("Daily Panchang")
  await expect(p.getByRole("option", { name: "Search the blogs for “panchang”" })).toBeVisible()
  await shot(p, "search")
  await box.press("Escape")
  await expect(p.getByRole("option")).toHaveCount(0)
  await box.press("ArrowDown")
  await box.press("ArrowDown")
  await expect(p.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true")
  await box.fill("zzqx")
  await expect(p.getByRole("option")).toHaveCount(3)
  await box.press("Enter")
  await expect(p).toHaveURL(/\/blogs\?q=zzqx/)
  expect(await p.evaluate(() => (window as any).same)).toBe(true)

  await p.goto("/privacy")
  await p.goto("/no-such-page-x")
  await expect(heading(p)).toBeVisible()
  await expect(p.getByText("Did you mean")).toHaveCount(0)
  const planet = () => p.locator(".lp-planet").evaluate((e) => getComputedStyle(e).transform)
  await p.waitForTimeout(500)
  expect(await planet()).toBe("none")
  await p.getByRole("link", { name: "Back to Home" }).hover()
  await p.waitForTimeout(1100)
  expect(await planet()).toBe("matrix(1, 0, 0, 1, -51, 75)")
  await shot(p, "home")
  await p.getByRole("button", { name: "Go Back" }).click()
  await expect(p).toHaveURL(/\/privacy$/)
  await p.goto("/no-such-page-x")
  await p.evaluate(() => void ((window as any).same = true))
  await p.getByRole("link", { name: "Back to Home" }).click()
  await expect(p).toHaveURL(/3060\/$/)
  expect(await p.evaluate(() => (window as any).same)).toBe(true)
})

test("its code is not sent with other pages", async ({ page: p }) => {
  const texts: Promise<string>[] = []
  p.on("response", (r) => void (/\.js/.test(r.url()) && texts.push(r.text().catch(() => ""))))
  await p.goto("/privacy")
  await p.waitForLoadState("networkidle")
  expect((await Promise.all(texts)).some((t) => t.includes("lp-drift"))).toBe(false)
})
