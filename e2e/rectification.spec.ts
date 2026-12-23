import { expect, type Page } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

const PATH = "/birth-time-rectification"
const wide = async (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
/** Made-up events of a made-up person. */
const EVENTS = [["Career", "First job or new job", "2010-08-02"], ["Marriage and relationships", "Marriage", "2014-12-07"], ["Children", "Birth of a child", "2017-03-19"], ["Property and money", "Property or vehicle purchase", "2019-10-05"]] as const

test("from the home page to a chosen time in the Kundli, with the original untouched", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/")
  await page.getByRole("link", { name: "Unsure of the birth time?" }).click()
  await page.waitForURL(`**${PATH}`)
  await expect(page.getByRole("heading", { level: 1, name: "Birth Time Rectification" })).toBeVisible()

  // A guest fills everything in; the entries survive a reload and signing in.
  await page.getByLabel("Full name").fill("Ana Example")
  await page.getByLabel("Date of birth").first().fill("1988-06-23")
  await page.getByRole("combobox", { name: "Place of birth" }).fill("Pune")
  await page.getByRole("option").first().click()
  await page.getByRole("button", { name: "Continue" }).click()
  await expect(page.getByRole("heading", { level: 2, name: "Birth time" })).toBeVisible()
  await page.getByLabel("Time you have").fill("06:15")
  await page.getByRole("button", { name: "±30 minutes" }).click()
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("button", { name: "Continue" }).click()
  await expect(page.getByText("Add at least one life event.")).toBeVisible()
  for (const [area, kind, date] of EVENTS) {
    await page.getByRole("button", { name: area, exact: true }).click()
    await page.getByLabel("What happened?").selectOption({ label: kind })
    await page.getByLabel("Date", { exact: true }).or(page.getByRole("textbox", { name: /^Date/ })).first().fill(date)
    await page.getByRole("button", { name: "Save event" }).click()
  }
  await page.getByRole("button", { name: "Health", exact: true }).click()
  await page.getByLabel("How well do you know the date?").selectOption({ label: "Only the year" })
  await page.getByLabel("Year").fill("2015")
  await page.getByRole("button", { name: "Save event" }).click()
  await expect(page.getByText("5 events in 5 areas.")).toBeVisible()
  await page.reload()
  await expect(page.getByText("5 events in 5 areas.")).toBeVisible()
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("checkbox", { name: /^KP/ }).check()
  await page.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/review.png`, fullPage: true })
  await page.getByRole("button", { name: "Find the best-supported time" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Email", { exact: true }).fill(PEOPLE.ana[0])
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await dialog.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()

  // The result.
  await expect(page.getByRole("heading", { name: "Event by event" })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText("06:15 · ±30 minutes")).toBeVisible()
  await expect(page.getByText(/^(Inconclusive|Weak support|Moderate support|Good support)$/)).toBeVisible()
  await expect(page.locator("figure svg").nth(1)).toBeVisible({ timeout: 15_000 })
  const slider = page.getByRole("slider", { name: "Possible birth times" })
  const before = await slider.getAttribute("aria-valuetext")
  await slider.focus()
  await page.keyboard.press("ArrowRight")
  expect(await slider.getAttribute("aria-valuetext")).not.toBe(before)
  const wedding = page.locator("li details", { hasText: "07/12/2014" })
  await wedding.locator("summary").click()
  await expect(wedding.getByText("Mahadasha", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "KP", exact: true }).click()
  // An opened event stays open, so the methods can be compared.
  await expect(wedding.getByText("Cusp sub-lord")).toBeVisible()
  await page.getByRole("button", { name: "Parashari", exact: true }).click()
  for (const width of [320, 375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await wide(page), `${width}`).toBeLessThanOrEqual(0)
    if (width === 375 || width === 1280) await page.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/result-${width}.png`, fullPage: true })
  }

  // Saving needs consent; choosing a time needs a second yes.
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.getByRole("button", { name: "Save report" }).click()
  await expect(dialog.getByRole("button", { name: "Save report" })).toBeDisabled()
  await dialog.getByRole("checkbox").check()
  await dialog.getByRole("button", { name: "Save report" }).click()
  await page.waitForURL(new RegExp(`${PATH}/[0-9a-f-]{36}$`))
  await page.getByRole("button", { name: "Choose a time…" }).click()
  await dialog.getByLabel("Time", { exact: true }).fill("06:20:10")
  await dialog.getByRole("checkbox").check()
  await dialog.getByRole("button", { name: "Confirm this time" }).click()
  await expect(page.getByText("23/06/1988, 06:20:10")).toBeVisible()
  await expect(page.getByText("06:15 · ±30 minutes")).toBeVisible()
  const report = page.url()
  await page.getByRole("button", { name: "Use in Kundli and other tools" }).click()
  await page.waitForURL("**/dashboard")
  await expect(page.getByText("Ana Example (rectified)").first()).toBeVisible()
  // The birth details in the account are what they were.
  const own = await page.evaluate(() => fetch("/api/account/charts").then((r) => r.json()))
  expect(own.charts.find((c: { isSelf: boolean }) => c.isSelf).input.time).toBe("06:15")

  await page.goto(PATH)
  await expect(page.getByText("Your chosen time: 23/06/1988, 06:20:10")).toBeVisible()
  await page.goto(report)
  await page.getByRole("button", { name: "Delete report" }).click()
  await dialog.getByRole("button", { name: "Delete", exact: true }).click()
  await page.waitForURL(`**${PATH}`)
  await expect(page.getByText("Saved reports")).toHaveCount(0)
})
test("sends the old address on, and asks guests to sign in for a report", async ({ page }) => {
  await page.goto("/advanced/rectification")
  await page.waitForURL(`**${PATH}`)
  await page.goto(`${PATH}/00000000-0000-4000-8000-000000000000`)
  await expect(page.getByText("Please sign in first.")).toBeVisible()
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto("/")
  expect(await wide(page)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/home-375.png` })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/home-1280.png` })
})
test("is translated, and fits a phone in every language", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const language of ["हिन्दी", "தமிழ்"]) {
    await page.goto(PATH)
    await page.getByRole("button", { name: /English|हिन्दी/ }).first().click()
    await page.getByText(language, { exact: true }).first().click()
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Birth Time Rectification")
    expect(await wide(page), language).toBeLessThanOrEqual(0)
  }
})
