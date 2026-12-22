import { readFileSync } from "node:fs"
import { expect } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

const PATH = "/numerology/lo-shu-grid"
const signIn = async (page: import("@playwright/test").Page, email: string) => {
  await page.goto(`/login?next=${encodeURIComponent(PATH)}`)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL((u) => u.pathname === PATH)
}

test("shows the report from the saved birth date without asking for anything, on every screen", async ({ page }) => {
  await signIn(page, PEOPLE.ana[0])
  await expect(page.getByRole("heading", { level: 1, name: "Your Lo Shu Grid" })).toBeVisible()
  await expect(page.getByText("Ana Example · 23/06/1988")).toBeVisible()
  const report = page.locator(".lo-shu-report")
  await expect(report.locator("input, select, textarea")).toHaveCount(0)
  for (const gone of ["Sources", "Based on", "Save to my account", "New calculation", "numerologist.in"]) await expect(report.getByText(gone, { exact: gone === "Sources" })).toHaveCount(0)
  // Seven digits of the date, and Driver 5 and Conductor 1.
  await expect(report.getByRole("button", { name: "Number 8: present 2 times" })).toBeVisible()
  await expect(report.getByRole("button", { name: "Number 1: present 2 times" })).toBeVisible()
  await expect(report.getByRole("button", { name: "Number 4: missing" })).toBeVisible()
  await expect(report.getByText("7 of 9 numbers")).toBeVisible()
  await expect(report.getByText("6 of 9 numbers")).toBeVisible()
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}`).toBeLessThanOrEqual(0)
  }
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()])
  expect(file.suggestedFilename()).toBe("kalyan-lo-shu-grid.pdf")
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-")
})
test("asks guests to sign in, and an account without birth details to add them", async ({ page }) => {
  await page.goto(PATH)
  await expect(page.locator("main, body").first().getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", `/login?next=${PATH}`)
  await signIn(page, PEOPLE.ben[0])
  await expect(page.getByRole("link", { name: "Add birth details" })).toHaveAttribute("href", "/profile")
})
