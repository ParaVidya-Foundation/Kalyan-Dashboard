import { expect, type Browser, type Page } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

const KEY = "kalyan-kundli"
async function device(browser: Browser) {
  const context = await browser.newContext({ baseURL: "http://localhost:3060" })
  await context.addCookies([{ name: "kalyan-consent", value: "1.0.0", url: "http://localhost:3060" }])
  return context.newPage()
}
async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL((u) => !u.pathname.startsWith("/login"))
}
async function make(page: Page, name: string) {
  await page.goto("/")
  await page.getByLabel("Full name").fill(name)
  await page.getByLabel("Date of birth").first().fill("1988-06-23")
  await page.getByLabel("Time of birth").fill("06:15")
  await page.getByRole("combobox", { name: "Place of birth" }).fill("Pune")
  await page.getByRole("option", { name: /Pune/ }).first().click()
  await page.getByRole("button", { name: "Generate Kundli" }).click()
  await page.waitForURL("**/dashboard")
}
const card = (page: Page, name: string) => page.locator("article", { has: page.getByRole("heading", { name, exact: true }) })
const copies = (page: Page) => page.evaluate((k) => ((JSON.parse(localStorage.getItem(k) ?? "{}").state?.savedCharts ?? []) as { chart: { input: { name: string } }; accountId?: string; waiting?: string }[]).map((c) => ({ name: c.chart.input.name, mine: !!c.accountId, waiting: !!c.waiting })), KEY)

test("a kundli made on one device opens, changes and disappears on the other", async ({ browser }) => {
  test.setTimeout(150_000)
  const laptop = await device(browser)
  const phone = await device(browser)
  await phone.setViewportSize({ width: 375, height: 800 })
  await signIn(laptop, PEOPLE.ivy[0], "/KundliCloud")
  await make(laptop, "Cloud One")
  await expect.poll(() => copies(laptop)).toEqual([{ name: "Cloud One", mine: true, waiting: false }])

  // The connection to the account fails: the kundli still opens, and goes later.
  await laptop.route("**/api/account/charts", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()))
  await make(laptop, "Cloud Two")
  await expect.poll(() => copies(laptop)).toContainEqual({ name: "Cloud Two", mine: false, waiting: true })
  await laptop.unroute("**/api/account/charts")
  await laptop.goto("/KundliCloud")
  await expect.poll(() => copies(laptop)).toContainEqual({ name: "Cloud Two", mine: true, waiting: false })
  await expect(laptop.getByText("Saved to your account. Sign in on any device to open them.")).toBeVisible()
  await laptop.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/cloud-1280.png` })

  // The phone has never seen them.
  await signIn(phone, PEOPLE.ivy[0], "/KundliCloud")
  await expect(card(phone, "Cloud One")).toBeVisible()
  await expect(card(phone, "Cloud Two")).toBeVisible()
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await phone.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/cloud-375.png` })
  await card(phone, "Cloud One").getByRole("button", { name: "View" }).click()
  await phone.waitForURL("**/dashboard")
  await expect(phone.getByText("Charts, dashas and calculations for Cloud One")).toBeVisible()

  // A new time and a folder from the phone, then a deletion.
  await phone.goto("/KundliCloud")
  await card(phone, "Cloud One").getByRole("button", { name: "Edit" }).click()
  await phone.getByRole("dialog").getByLabel("TOB").fill("07:20")
  await phone.getByRole("dialog").getByLabel("Tags (comma separated)").fill("family")
  await phone.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click()
  await expect(card(phone, "Cloud One").getByText("07:20")).toBeVisible()
  await card(phone, "Cloud Two").getByRole("button", { name: "Edit" }).click()
  await phone.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click()
  await phone.getByRole("dialog").getByRole("alert").getByRole("button", { name: "Delete", exact: true }).click()
  await expect(card(phone, "Cloud Two")).toHaveCount(0)
  await laptop.goto("/KundliCloud")
  await expect(card(laptop, "Cloud One").getByText("07:20")).toBeVisible()
  await expect(card(laptop, "Cloud One").getByText("family")).toBeVisible()
  await expect(laptop.locator("article")).toHaveCount(1)
  await expect.poll(async () => (await copies(laptop)).map((c) => c.name)).not.toContain("Cloud Two")

  // Signing out takes them off this device; a stranger here doesn't see them.
  await phone.getByRole("button", { name: /account/i }).first().click()
  await phone.getByRole("menuitem", { name: "Log out" }).click()
  await expect.poll(() => copies(phone).catch(() => null)).toEqual([])
  await signIn(phone, PEOPLE.ben[0], "/KundliCloud")
  await expect(phone.getByText("No kundlis found.", { exact: false })).toBeVisible()
  await laptop.context().close()
  await phone.context().close()
})

test("a kundli without an owner is offered, never taken", async ({ browser }) => {
  test.setTimeout(90_000)
  const page = await device(browser)
  await signIn(page, PEOPLE.sam[0], "/KundliCloud")
  await make(page, "Older One")
  await expect.poll(() => copies(page)).toEqual([{ name: "Older One", mine: true, waiting: false }])
  // As it was before kundlis had an owner, and not in the account.
  await page.evaluate(async (k) => {
    const { charts } = await (await fetch("/api/account/charts")).json()
    for (const c of charts) await fetch(`/api/account/charts/${c.id}`, { method: "DELETE" })
    const all = JSON.parse(localStorage.getItem(k)!)
    all.state.savedCharts.forEach((c: { accountId?: string }) => delete c.accountId)
    localStorage.setItem(k, JSON.stringify(all))
  }, KEY)
  await page.goto("/KundliCloud")
  await expect(page.getByText("1 of these are only in this browser. Are they yours?")).toBeVisible()
  expect(await copies(page)).toEqual([{ name: "Older One", mine: false, waiting: false }])
  await page.getByRole("button", { name: "Save them to my account" }).click()
  await expect.poll(() => copies(page)).toEqual([{ name: "Older One", mine: true, waiting: false }])
  await page.context().close()
})

test("the button above the home form ends where the form ends", async ({ page }) => {
  await page.goto("/")
  for (const width of [375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const right = async (l: ReturnType<Page["locator"]>) => l.evaluate((e) => Math.round(e.getBoundingClientRect().right))
    expect(await right(page.getByRole("link", { name: "Unsure of the birth time?" })), `${width}`).toBe(await right(page.locator("section[aria-labelledby=kundli-form-title]")))
  }
  await page.screenshot({ path: `${process.env.SHOTS ?? "test-results"}/home-1920.png` })
})
