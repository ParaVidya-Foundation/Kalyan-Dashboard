import { expect, type Page } from "@playwright/test"
import { test } from "./test"
import { PASSWORD, PEOPLE } from "./people"

/** The Tests pages: the public one at /education/test, and one's own progress at /your-test. */
const signIn = async (page: Page, next: string) => {
  await page.goto(`/login?next=${encodeURIComponent(next)}`)
  await page.getByLabel(/^e-?mail/i).first().fill(PEOPLE.ben[0])
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`${next}$`))
}
const mark = (page: Page) => page.evaluate(() => void ((window as never as { same: boolean }).same = true))
const same = (page: Page) => page.evaluate(() => (window as never as { same?: boolean }).same === true)
const fits = async (page: Page) => {
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${page.url()} at ${width}`).toBeLessThanOrEqual(0)
  }
}
const intro = (page: Page) => page.getByRole("heading", { name: /Test Your/ })

test("guests: the public page is open, one's own asks to sign in, old stage links still work", async ({ page }) => {
  await page.goto("/education/test")
  await expect(intro(page)).toBeVisible()
  await fits(page)
  await page.goto("/your-test")
  await expect(page).toHaveURL(/\/login\?next=%2Fyour-test$/)
  await page.goto("/education/test/Roadmap/signs")
  await expect(page).toHaveURL(/\/your-test\/signs$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zodiac Signs (Rashi)")
  await page.goto("/education/test/Roadmap/Topic")
  await expect(page).toHaveURL(/\/Roadmap\/Topic$/)
  await page.goto("/education/test/Roadmap")
  await page.getByRole("link", { name: /What is Vedic Astrology/ }).click()
  await expect(page).toHaveURL(/\/your-test\/vedic-astrology$/)
  expect((await page.request.get("/your-test/nothing")).status()).toBe(404)
})

test("signed in: both pages, the side menu, a stage, a test result that stays", async ({ page }) => {
  await signIn(page, "/your-test")
  const menu = page.getByRole("navigation", { name: "Menu", exact: true })
  await expect(page.getByRole("heading", { name: "Your learning path" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "Tests" })).toHaveAttribute("aria-current", "page")
  await expect(page.getByText("0 of 16 stages completed")).toBeVisible()
  await mark(page)
  await page.getByRole("link", { name: "What is Vedic Astrology" }).first().click()
  await expect(page).toHaveURL(/\/your-test\/vedic-astrology$/)
  await expect(menu.getByRole("link", { name: "Tests" })).toHaveAttribute("aria-current", "page")
  const answers = page.locator("section[aria-labelledby=test] fieldset")
  await expect(answers).toHaveCount(6)
  for (const q of await answers.all()) await q.getByRole("radio").first().check({ force: true })
  await page.getByRole("button", { name: "Check my answers" }).click()
  await expect(page.getByRole("heading", { name: "Your results" })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/your-test$/)
  expect(await same(page)).toBe(true)
  await page.reload()
  await expect(page.locator("dl div", { hasText: "Tests taken" }).first()).toContainText("1")
  await fits(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/education/test")
  await expect(intro(page)).toBeVisible()
  await expect(page.getByText("stages completed")).toHaveCount(0)
})

test("the profile leads to the editor, and the old list address to the list", async ({ page }) => {
  await signIn(page, "/blogs")
  await fits(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/profile")
  await mark(page)
  await page.getByRole("link", { name: "Write a Blog" }).click()
  await expect(page).toHaveURL(/\/blogs\/write$/)
  expect(await same(page)).toBe(true)
  await page.goto("/blogs/new")
  await expect(page).toHaveURL(/\/blogs\/write$/)
  await page.goto("/blogs/write?show=trash")
  await expect(page).toHaveURL(/\/blogs\/edit\?show=trash$/)
  await expect(page.getByRole("heading", { name: "My articles" })).toBeVisible().catch(() => expect(page.getByRole("heading", { name: "Write for KALYAN" })).toBeVisible())
})
