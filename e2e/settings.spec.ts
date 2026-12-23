import { expect, type Page } from "@playwright/test"
import { PASSWORD } from "./people"
import { test } from "./test"

/** Every settings page in a real browser: each choice is changed, and read again after a reload. */
const PAGES = ["", "/security", "/privacy", "/notifications", "/preferences", "/data", "/connections", "/help"]

async function signInAnd(page: Page, path: string, email: string) {
  await page.goto(`/login?next=${encodeURIComponent(path)}`)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL((u) => u.pathname === path)
}
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved." }).first()).toBeVisible()

test("sends guests to sign in", async ({ page }) => {
  await page.goto("/settings/security")
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fsecurity/)
})

test("every page fits every screen, also with extra large text", async ({ page }) => {
  await signInAnd(page, "/settings/preferences", "ben@kalyan.test")
  for (const size of ["normal", "larger"]) {
    await page.goto("/settings/preferences")
    await page.getByLabel("Text size").selectOption(size)
    if (size === "larger") await saved(page)
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      for (const p of PAGES) {
        await page.goto(`/settings${p}`)
        await expect(page.locator("h1")).toHaveText("Settings")
        await expect(page.getByRole("navigation", { name: "Settings" }).locator("[aria-current=page]")).toBeInViewport()
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(over, `${p || "/"} at ${width} ${size}`).toBeLessThanOrEqual(0)
      }
    }
  }
})

test("account: name, username, and the start of an email change", async ({ page }) => {
  await signInAnd(page, "/settings", "settings@kalyan.test")
  await page.getByLabel("Full name").fill("Changed Name")
  await page.getByRole("button", { name: "Cancel" }).click()
  await expect(page.getByLabel("Full name")).not.toHaveValue("Changed Name")
  await page.getByLabel("Full name").fill("Changed Name")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await saved(page)
  await page.reload()
  await expect(page.getByLabel("Full name").filter({ visible: true })).toHaveValue("Changed Name")

  const username = `sam-${Date.now().toString(36).replace(/\d/g, (d) => "ghjkmnpqrs"[Number(d)])}`
  await page.getByLabel("Username").filter({ visible: true }).fill("a")
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled()
  await page.getByLabel("Username").filter({ visible: true }).fill(username)
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await saved(page)
  await page.reload()
  await expect(page.getByLabel("Username").filter({ visible: true })).toHaveValue(username)

  await page.getByRole("button", { name: "Change email" }).click()
  const box = page.getByRole("dialog")
  await box.getByLabel("New email address").fill("elsewhere@kalyan.test")
  await box.getByLabel("Your password").fill("not-the-one-1")
  await box.getByRole("button", { name: "Send the confirmation links" }).click()
  await expect(box.getByText("That password is incorrect.")).toBeVisible()
  await expect(box.getByLabel("New email address")).toHaveValue("elsewhere@kalyan.test")
  await box.getByLabel("Your password").fill(PASSWORD)
  await box.getByRole("button", { name: "Send the confirmation links" }).click()
  await expect(box.getByText(/Check your inbox/)).toBeVisible()
  await box.getByRole("button", { name: "Close" }).last().click()
  await expect(box).toBeHidden()
  await expect(page.getByText("Change not confirmed yet")).toBeVisible()
})

test("security: another device is listed and signed out", async ({ page, browser }) => {
  const other = await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" })
  await signInAnd(await other.newPage(), "/settings/security", "devices@kalyan.test")
  await signInAnd(page, "/settings/security", "devices@kalyan.test")
  await expect(page.getByText("This device")).toHaveCount(1)
  await page.getByRole("button", { name: "Sign out: Safari, iPhone" }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
  await page.getByRole("button", { name: "Sign out: Safari, iPhone" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click()
  await expect(page.getByText(/^Signed out\./)).toBeVisible()
  await expect(page.getByText("Safari, iPhone")).toHaveCount(0)
})

test("privacy, notifications and preferences save by themselves", async ({ page }) => {
  await signInAnd(page, "/settings/privacy", "settings@kalyan.test")
  await page.getByRole("switch", { name: "Members can follow me" }).click()
  await saved(page)
  await page.getByLabel("Who can see your profile").selectOption("members")
  await page.getByText("Choose for each part").click()
  await page.getByLabel("Education", { exact: true }).selectOption("private")
  await saved(page)
  await page.waitForLoadState("networkidle")
  await page.reload()
  await expect(page.getByRole("switch", { name: "Members can follow me" })).not.toBeChecked()
  // While the page is still arriving, two copies of it exist for a moment.
  await expect(page.getByLabel("Who can see your profile")).toHaveCount(1)
  await expect(page.getByLabel("Who can see your profile")).toHaveValue("members")
  await page.getByText("Choose for each part").click()
  await expect(page.getByLabel("Education", { exact: true })).toHaveValue("private")

  await page.goto("/settings/notifications")
  await page.getByRole("switch", { name: "Endorsements" }).click()
  await saved(page)
  await page.reload()
  await expect(page.getByRole("switch", { name: "Endorsements" })).not.toBeChecked()
  await expect(page.getByRole("switch", { name: "New followers" })).toBeChecked()

  await page.goto("/settings/preferences")
  await page.getByLabel("Text size").selectOption("large")
  await expect(page.locator("html")).toHaveCSS("font-size", "18px")
  await page.getByLabel("Motion").selectOption("reduced")
  await page.getByLabel("Ayanamsa").selectOption("raman")
  await page.getByLabel("Time zone").selectOption("Europe/London")
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveCount(3)
  // Also on other pages, from the first paint.
  await page.goto("/contact", { waitUntil: "commit" })
  await expect(page.locator("html")).toHaveAttribute("data-text", "large")
  await page.goto("/settings/preferences")
  await expect(page.getByLabel("Ayanamsa")).toHaveValue("raman")
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/London")
  await expect(page.getByLabel("Motion")).toHaveValue("reduced")

  await page.getByLabel("Language", { exact: true }).selectOption("hi-IN")
  await expect(page.locator("html")).toHaveAttribute("lang", "hi-IN")
  await expect(page.locator("h1")).not.toHaveText("Settings")
})

test("a choice that can't be saved goes back, and says why", async ({ page, context }) => {
  await signInAnd(page, "/settings/notifications", "devices@kalyan.test")
  await page.waitForLoadState("networkidle")
  await context.setOffline(true)
  await page.getByRole("switch", { name: "New followers" }).click()
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't reach the server" })).toBeVisible()
  await expect(page.getByRole("switch", { name: "New followers" })).toBeChecked()
  await context.setOffline(false)
})

test("connected accounts: Google is joined with another address, and removed", async ({ page }) => {
  await signInAnd(page, "/settings/connections", "devices@kalyan.test")
  await page.getByRole("button", { name: "Connect", exact: true }).first().click()
  await page.getByRole("dialog").getByLabel("Your password").fill(PASSWORD)
  await page.getByRole("dialog").getByRole("button", { name: "Continue with Google" }).click()
  await page.getByLabel("Email").fill("private@elsewhere.test")
  await page.getByRole("button", { name: "Allow" }).click()
  await expect(page.getByText("The account is connected.")).toBeVisible()
  await expect(page.getByText("private@elsewhere.test")).toBeVisible()
  await page.getByRole("button", { name: "Disconnect" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click()
  await expect(page.getByText("Disconnected.")).toBeVisible()
  await expect(page.getByText("private@elsewhere.test")).toHaveCount(0)
})

test("data: the copy downloads, and the account is deleted only after proof", async ({ page }) => {
  await signInAnd(page, "/settings/data", "leaving@kalyan.test")
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).click()])
  expect(file.suggestedFilename()).toMatch(/^kalyan-data-\d{4}-\d\d-\d\d\.json$/)
  await page.getByRole("button", { name: "Delete account…" }).click()
  const box = page.getByRole("dialog")
  await box.getByLabel("Type DELETE to confirm").fill("DELETE")
  await box.getByLabel("Your password").fill("not-the-one-1")
  await box.getByRole("button", { name: "Delete my account permanently" }).click()
  await expect(box.getByText("That password is incorrect.")).toBeVisible()
  await box.getByLabel("Type DELETE to confirm").fill("DELETE")
  await box.getByLabel("Your password").fill(PASSWORD)
  await box.getByRole("button", { name: "Delete my account permanently" }).click()
  await page.waitForURL((u) => u.pathname === "/")
  await page.goto("/settings")
  await expect(page).toHaveURL(/\/login/)
})
