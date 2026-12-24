import { expect, type Page } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

/** The Notification Centre in a real browser: settings, the daily summary, reminders, history and languages. */
const SHOTS = process.env.SHOTS
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null)
async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL((u) => !u.pathname.startsWith("/login"))
}
const clock = (minutes: number, timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(Date.now() + minutes * 60_000)
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved." }).first()).toBeVisible()
const bell = (page: Page) => page.getByRole("button", { name: /^Notifications/ }).first()
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test("the daily summary arrives by itself, once, in parts that say what is tradition", async ({ page }) => {
  test.setTimeout(120_000)
  await signIn(page, PEOPLE.ana[0], "/settings/notifications")
  await expect(page.getByText(/^Pune, Asia\/Kolkata\. This is your place of birth/)).toBeVisible()
  await page.getByRole("switch", { name: "Quiet hours" }).click()
  await saved(page)
  await expect(page.getByLabel("Quiet from")).toHaveCount(0)
  await page.waitForLoadState("networkidle")
  // The test runs at any hour: the summary is asked for a minute ago.
  const time = page.getByLabel("Time of the daily notices")
  await time.fill(clock(-1, "Asia/Kolkata"))
  await time.blur()
  await expect(bell(page)).toHaveAccessibleName(/unread/, { timeout: 20_000 })
  await bell(page).click()
  await expect(page.getByRole("menu").getByText(/^(Your day|Today): /)).toBeVisible()
  await shot(page, "bell")
  await page.getByRole("menuitem", { name: "See all" }).click()
  await page.waitForURL("**/notifications")
  const summary = page.getByRole("listitem").filter({ hasText: "Daily summary" })
  await expect(summary).toHaveCount(1)
  await expect(summary.getByText("Astronomy and calendar · Pune")).toBeVisible()
  await expect(summary.getByText("Tradition", { exact: true })).toBeVisible()
  await expect(summary.getByText(/^Rahu Kalam, to avoid/)).toBeVisible()
  await page.reload()
  await expect(summary).toHaveCount(1)
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await fits(page)
    await shot(page, `history-${width}`)
  }
  await page.getByRole("link", { name: "Calendar", exact: true }).click()
  await expect(page).toHaveURL(/area=calendar/)
  await expect(summary).toHaveCount(1)
  await page.getByRole("link", { name: "Account", exact: true }).click()
  await expect(page.getByText("You're up to date")).toBeVisible()
  await page.goto("/notifications")
  await page.evaluate(() => localStorage.setItem("kalyan-locale", "hi-IN"))
  await page.reload()
  await expect(page.getByText(/^तिथि: /)).toBeVisible()
  await shot(page, "history-hindi")
  // The account remembers the language; the next tests expect English.
  await page.getByRole("button", { name: /हिन्दी/ }).click()
  await page.getByRole("menuitemradio", { name: /English/ }).click()
  await expect(page.getByText(/^Tithi: /)).toBeVisible()
  await page.waitForLoadState("networkidle")
})

test("choices stay, and reminders come when asked for", async ({ page }) => {
  test.setTimeout(120_000)
  await signIn(page, PEOPLE.ben[0], "/settings/notifications")
  // No birth details: New Delhi is used until a place is chosen, and personal notices say what they need.
  await expect(page.getByText("Times are for New Delhi until you choose where you live.")).toBeVisible()
  await expect(page.getByRole("link", { name: "Add your birth details" })).toBeVisible()
  await page.getByPlaceholder("Search for a city").fill("Pune")
  await page.getByRole("option", { name: /Pune/ }).first().click()
  await saved(page)
  await page.waitForLoadState("networkidle")
  await page.getByRole("switch", { name: "Hindu festivals" }).click()
  await saved(page)
  await page.waitForLoadState("networkidle")
  await page.reload()
  await expect(page.getByRole("switch", { name: "Hindu festivals" })).not.toBeChecked()
  await expect(page.getByRole("switch", { name: "Your birthday" })).toBeChecked()
  await expect(page.getByText(/^Pune.*Asia\/Kolkata$/)).toBeVisible()
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1400 })
    await fits(page)
    await shot(page, `settings-${width}`)
  }

  await page.goto("/notifications/reminders")
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  const add = async (title: string, minutes: number, lead: string) => {
    await page.getByLabel("Remind me of").fill(title)
    await page.getByLabel("Date", { exact: true }).fill(new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(Date.now() + minutes * 60_000))
    await page.getByLabel("Time", { exact: true }).fill(clock(minutes, zone))
    await page.getByLabel("Tell me").selectOption(lead)
    await page.getByRole("button", { name: "Add reminder" }).click()
  }
  await add("Yesterday's tea", -60, "0")
  await expect(page.getByText("Please choose a time in the future.")).toBeVisible()
  await add("Light the lamp", 20, "30")
  await expect(page.getByRole("listitem").filter({ hasText: "Light the lamp" })).toBeVisible()
  await add("Call the temple", 2880, "60")
  await expect(page.getByText("Call the temple")).toBeVisible()
  await fits(page)
  await shot(page, "reminders")
  await page.goto("/notifications?area=reminders")
  await expect(async () => {
    await page.reload()
    await expect(page.getByRole("listitem").filter({ hasText: "Light the lamp" })).toHaveCount(1, { timeout: 2000 })
  }).toPass({ timeout: 20_000 })
  await page.goto("/notifications/reminders")
  await expect(page.getByText("Light the lamp")).toHaveCount(0)
  await page.getByRole("button", { name: "Delete reminder: Call the temple" }).click()
  await expect(page.getByText("No reminders yet")).toBeVisible()

  // A good hour of tomorrow.
  await page.goto("/muhurta")
  await page.getByRole("button", { name: "Next day" }).click()
  await page.getByRole("button", { name: "Remind me" }).first().click()
  await expect(page.getByText("Reminder set, 10 minutes before")).toBeVisible()
  await shot(page, "muhurta")
  await page.goto("/notifications/reminders")
  await expect(page.getByRole("main").getByText("Good hours")).toBeVisible()
})
