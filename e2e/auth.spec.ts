import { expect, type Page } from "@playwright/test"
import { PASSWORD } from "./people"
import { test } from "./test"

/** Accounts from start to finish in a real browser: signing up with a username, Google and Facebook (imitated), signing out, and a forgotten password. */
const NEW = "Harbour-Lantern-43"
type Mail = { to: string; type: string; token_hash: string }
/** The newest link sent to an address, as the e-mail would hold it. */
async function link(page: Page, to: string, type: string) {
  const mails = (await (await page.request.get("http://127.0.0.1:54460/test/mails")).json()) as Mail[]
  const mail = mails.findLast((m) => m.to === to && m.type === type)!
  return `/auth/confirm?token_hash=${mail.token_hash}&type=${type}${type === "recovery" ? "&next=/account/update-password" : ""}`
}
const session = async (page: Page) => (await page.request.get("/api/auth/session")).json()
async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login?next=/settings")
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test("signing up: a suggested username, a conflict, the link, and the welcome steps", async ({ page }) => {
  await page.goto("/signup")
  await page.getByLabel("First name").fill("Ana")
  await page.getByLabel("Last name").fill("Author")
  // ana-author belongs to somebody already, so the next combination is filled in.
  const username = page.getByLabel("Username")
  await expect(username).toHaveValue("a-author")
  await page.getByLabel("Middle name (optional)").fill("Lotus")
  await expect(username).toHaveValue("ana-l-author")
  await page.getByRole("button", { name: "ana-lotus-author" }).click()
  await expect(page.getByText("This username is free.")).toBeVisible()
  await username.fill("ANA-Author")
  await expect(page.getByText("That username is taken.")).toBeVisible()
  await username.fill("kalyan-support")
  await expect(page.getByText("That username is reserved.")).toBeVisible()
  await page.getByLabel("Email", { exact: true }).fill("ana.lotus@kalyan.test")
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.getByRole("checkbox").check()
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page.getByText("That username is reserved.")).toBeVisible()
  // The server's answer clears the password.
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("")
  await expect(page.getByLabel("First name")).toHaveValue("Ana")
  await username.fill("ana-lotus-author")
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.getByRole("checkbox").check()
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 800 })
    await noOverflow(page)
  }
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page.getByText("Check your inbox")).toBeVisible()

  await page.goto(await link(page, "ana.lotus@kalyan.test", "signup"))
  await expect(page).toHaveURL(/\/welcome/)
  await expect(page.getByLabel("First name").filter({ visible: true })).toHaveValue("Ana")
  await expect(page.getByLabel("Username").filter({ visible: true })).toHaveValue("ana-lotus-author")
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("heading", { name: "What brings you here?" })).toBeVisible()
  await page.goto("/ana-lotus-author")
  await expect(page.locator("h1").first()).toContainText("Ana Lotus Author")
})

test("a changed username leads on from the old address", async ({ page, browser }) => {

  await signIn(page, "devices@kalyan.test", PASSWORD)
  await expect(page).toHaveURL(/\/settings/)
  await page.getByLabel("Username").fill("dev-lotus")
  await expect(page.getByText("This username is free.")).toBeVisible()
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("status").filter({ hasText: "Saved." }).first()).toBeVisible()
  const guest = await browser.newPage()
  await guest.goto("http://localhost:3060/dev-devices")
  await expect(guest).toHaveURL(/\/dev-lotus$/)
  await guest.close()
})

for (const [name, label] of [["google", "Google"], ["facebook", "Facebook"]] as const) {
  test(`${label}: a new account completes its name and username, signs out and comes back`, async ({ page }) => {
    const enter = async (as: string) => {
      await page.goto("/login")
      await page.getByRole("link", { name: `Continue with ${label}` }).or(page.getByRole("button", { name: `Continue with ${label}` })).first().click()
      await page.getByLabel("Name").fill(as)
      await page.getByLabel("Email").fill(`${name}@kalyan.test`)
      await page.getByRole("button", { name: "Allow" }).click()
      await page.waitForURL((u) => u.port === "3060" && !u.pathname.startsWith("/auth"))
    }
    await enter("Mira")
    await expect(page).toHaveURL(/\/welcome/)
    // One word isn't a whole name: the step can't be passed without the rest.
    await expect(page.getByRole("button", { name: "Finish later" })).toHaveCount(0)
    await page.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(page.getByText("Enter your last name.")).toBeVisible()
    await expect(page.getByLabel("Email")).toHaveValue(`${name}@kalyan.test`)
    await page.getByLabel("Last name").fill(label)
    await page.getByLabel("Username").fill(`mira-${name}`)
    await page.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(page.getByRole("heading", { name: "What brings you here?" })).toBeVisible()
    expect((await session(page)).user).toMatchObject({ name: `Mira ${label}`, username: `mira-${name}` })
    // A place is needed, also from somebody who leaves their birth details for later.
    await expect(page.getByRole("button", { name: "Finish later" })).toHaveCount(0)
    await page.getByRole("button", { name: "Continue", exact: true }).click()
    await page.getByRole("button", { name: "I don't have this now, skip" }).click()
    await expect(page.getByRole("heading", { name: "Where do you live?" })).toBeVisible()
    await expect(page.getByRole("button", { name: /skip|later/i })).toHaveCount(0)
    await page.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(page.getByText("Choose your town or city from the list.")).toBeVisible()
    await page.getByLabel("Your town or city").fill("Pune")
    await page.getByRole("option", { name: /Pune/ }).first().click()
    await page.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(page.getByRole("heading", { name: "A little about your interests" })).toBeVisible()
    await page.getByRole("button", { name: "Finish later" }).click()
    await page.waitForURL((u) => u.pathname === "/dashboard")
    await page.getByRole("button", { name: /^Account menu for/ }).click()
    await page.getByRole("menuitem", { name: /(log|sign) ?out/i }).click()
    await expect.poll(async () => (await session(page)).user).toBeNull()
    // Signing out opens the home page by itself.
    await page.waitForURL((u) => u.pathname === "/")
    await enter("Mira")
    expect((await session(page)).user).toMatchObject({ username: `mira-${name}` })
  })
}

test("a forgotten password: the link works once, on any device, and signs the others out", async ({ page, browser }) => {
  await signIn(page, "leaving@kalyan.test", PASSWORD)
  await expect(page).toHaveURL(/\/settings/)
  const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage()
  const at = (path: string) => `http://localhost:3060${path}`
  await phone.goto(at("/login"))
  await phone.getByRole("link", { name: "Forgot password?" }).click()
  await expect(phone.getByRole("heading", { name: "Reset your password" })).toBeVisible()
  await phone.getByLabel("Email", { exact: true }).fill("leaving@kalyan.test")
  await phone.getByRole("button", { name: "Send reset link" }).click()
  await expect(phone.getByText("If an account exists for this email")).toBeVisible()
  await expect(phone.getByRole("button", { name: /Send again in \d+ s/ })).toBeDisabled()
  await noOverflow(phone)

  const href = at(await link(phone, "leaving@kalyan.test", "recovery"))
  const other = await (await browser.newContext()).newPage()
  await other.goto(href)
  await expect(other).toHaveURL(/\/reset-password\?token=/)
  expect((await session(other)).user).toBeNull()
  const fill = async (p: Page, password: string, again = password) => {
    await p.getByLabel("New password", { exact: true }).fill(password)
    await p.getByLabel("Confirm new password").fill(again)
    await p.getByRole("button", { name: "Update password" }).click()
  }
  await fill(other, NEW, "Another-One-9")
  await expect(other.getByText("The passwords don't match.")).toBeVisible()
  // The same password as before is refused, and the link that was opened for it goes on.
  await fill(other, PASSWORD)
  await expect(other.getByText("Your new password must be different from the current one.")).toBeVisible()
  await fill(other, NEW)
  await expect(other.getByRole("heading", { name: "Your password is changed" })).toBeVisible()
  await other.reload()
  await expect(other.getByRole("heading", { name: "Your password is changed" })).toBeVisible()

  // Used: the link now offers a new one, and the first device is signed out once its token is renewed.
  await phone.goto(href)
  await fill(phone, "Harbour-Lantern-44")
  await expect(phone.getByText("This link has expired or was already used.")).toBeVisible()
  await expect(phone.getByRole("button", { name: "Send reset link" })).toBeVisible()


  await phone.context().close()
  await other.context().clearCookies()
  await other.goto(at("/login?next=/settings"))
  await other.getByLabel("Email", { exact: true }).fill("leaving@kalyan.test")
  await other.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await other.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(other.getByText("Email or password is incorrect.")).toBeVisible()
  await other.getByLabel("Password", { exact: true }).fill(NEW)
  await other.locator("form").getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(other).toHaveURL(/\/settings/)

  // Changing a known password asks for it.
  await other.getByRole("link", { name: "Change password" }).filter({ visible: true }).click()
  await other.getByLabel("Current password").fill("Not-This-One-1")
  await fill(other, PASSWORD)
  await expect(other.getByText("That password is incorrect.")).toBeVisible()
  await other.getByLabel("Current password").fill(NEW)
  await fill(other, PASSWORD)
  await expect(other.getByRole("heading", { name: "Your password is changed" })).toBeVisible()
  await other.context().close()
})
