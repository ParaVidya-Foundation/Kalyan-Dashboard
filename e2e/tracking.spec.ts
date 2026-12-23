import { expect, type Page } from "@playwright/test"
import { test } from "./test"

/**
 * Cookie choices and measurement in a real browser, with made-up ids. Needs a build made with
 * NEXT_PUBLIC_GA_ID=G-TEST00000 NEXT_PUBLIC_GTM_ID=GTM-TEST000 NEXT_PUBLIC_META_PIXEL_ID=1234567890123.
 * Google and Meta are never reached: their scripts are answered with nothing.
 */
test.skip(!process.env.E2E_TRACKING, "made-up ids are needed")

const OUTSIDE = /googletagmanager|google-analytics|facebook/
async function watch(page: Page) {
  const asked: string[] = []
  await page.context().route(OUTSIDE, (r) => (asked.push(r.request().url()), r.fulfill({ contentType: "text/javascript", body: "" })))
  return asked
}
const events = (page: Page) => page.evaluate(() => (window.dataLayer ?? []).map((a) => JSON.parse(JSON.stringify(Array.from(a as ArrayLike<unknown>)))).filter((a) => a[0] === "event"))
const pixel = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify(window.fbq?.queue ?? [])) as unknown[][])
const box = (page: Page) => page.getByRole("region", { name: "Cookie choices" })

test("nothing is loaded before a choice, or after declining", async ({ page }) => {
  const asked = await watch(page)
  const refused: string[] = []
  page.on("console", (m) => m.text().includes("Content Security Policy") && refused.push(m.text()))
  await page.goto("/panchang")
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 700 })
    await expect(box(page)).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  }
  // It must not cover a form.
  for (const path of ["/login", "/signup"]) {
    await page.goto(path)
    await expect(page.locator("h1").first()).toBeVisible()
    await expect(box(page)).toHaveCount(0)
  }
  await page.goto("/panchang")
  await box(page).getByRole("button", { name: "Decline" }).click()
  await expect(box(page)).toHaveCount(0)
  await page.reload()
  await expect(page.locator("h1").first()).toBeVisible()
  await expect(box(page)).toHaveCount(0)
  expect([asked, refused]).toEqual([[], []])
})

test("allowing: pages are counted, search words, usernames and private pages stay out, and it can be taken back", async ({ page }) => {
  const asked = await watch(page)
  const refused: string[] = []
  page.on("console", (m) => m.text().includes("Content Security Policy") && refused.push(m.text()))
  await page.goto("/panchang?utm_source=test")
  await box(page).getByRole("button", { name: "Allow all" }).click()
  await expect.poll(() => asked.length).toBe(3)
  await expect.poll(async () => (await events(page)).length).toBe(1)
  expect((await events(page))[0]).toEqual(["event", "page_view", expect.objectContaining({ page_location: "http://localhost:3060/panchang?utm_source=test" })])
  expect((await pixel(page)).map((a) => a.slice(0, 2))).toEqual([["set", "autoConfig"], ["init", "1234567890123"], ["track", "PageView"]])

  await page.goto("/blogs?q=private+words")
  await expect.poll(async () => (await events(page)).length).toBe(1)
  expect(JSON.stringify(await events(page))).not.toContain("private")
  expect(await pixel(page)).toEqual([])
  await page.goto("/ana-author")
  await expect.poll(async () => JSON.stringify(await events(page))).toContain("/member-profile")
  expect(JSON.stringify(await events(page))).not.toMatch(/ana/i)

  asked.length = 0
  await page.goto("/reset-password?token=secret")
  await page.waitForLoadState("networkidle")
  expect(asked).toEqual([])

  await page.goto("/panchang")
  await page.context().addCookies([{ name: "_ga", value: "x", url: "http://localhost:3060" }, { name: "_fbp", value: "x", url: "http://localhost:3060" }])
  await page.getByRole("button", { name: "Cookie choices" }).click()
  await expect(box(page).getByLabel(/Statistics/)).toBeChecked()
  asked.length = 0
  await Promise.all([page.waitForEvent("load"), box(page).getByRole("button", { name: "Decline" }).click()])
  await expect(page.locator("h1").first()).toBeVisible()
  expect((await page.context().cookies()).filter((c) => /^_/.test(c.name))).toEqual([])
  expect([asked, refused]).toEqual([[], []])
})

test("a new account is reported once, with the way of signing up only", async ({ page }) => {
  await watch(page)
  await page.goto("/panchang")
  await box(page).getByRole("button", { name: "Allow all" }).click()
  await page.goto("/login")
  await page.getByRole("link", { name: "Continue with Google" }).or(page.getByRole("button", { name: "Continue with Google" })).first().click()
  await page.getByLabel("Name").fill("Mira Measured")
  await page.getByLabel("Email").fill("measured@kalyan.test")
  await page.getByRole("button", { name: "Allow" }).click()
  await expect(page).toHaveURL(/\/welcome/)
  await page.goto("/panchang")
  await expect.poll(async () => (await events(page)).filter((e) => e[1] === "sign_up")).toEqual([["event", "sign_up", { method: "google" }]])
  expect(JSON.stringify([await events(page), await pixel(page)])).not.toMatch(/mira|measured/i)
  expect((await pixel(page)).at(-1)?.slice(0, 2)).toEqual(["track", "CompleteRegistration"])
  await page.reload()
  await expect.poll(async () => (await events(page)).length).toBe(1)
})
