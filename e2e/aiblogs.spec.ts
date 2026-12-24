import AxeBuilder from "@axe-core/playwright"
import { expect, type Browser, type Page } from "@playwright/test"
import { PASSWORD, PEOPLE } from "./people"
import { test } from "./test"

/** /research/aiblogs and its desk: how the page fits, who sees the way in, and an article from the first word to its readers. */
test.describe.configure({ mode: "serial" })
// A new address each time: a build keeps the pages of earlier runs on disk, while the database starts empty.
const RUN = Date.now().toString(36)
const TITLE = `Teaching a beacon to read palms ${RUN}`, SLUG = `teaching-a-beacon-to-read-palms-${RUN}`, LIST = "/research/aiblogs"
const WORDS = Array.from({ length: 70 }, (_, i) => `beacon${i}`).join(" ")
let ivy: Page, ada: Page, ben: Page, guest: Page
let id = ""

async function signIn(browser: Browser, who: keyof typeof PEOPLE) {
  const page = await (await browser.newContext()).newPage()
  await page.goto("/login")
  await page.getByLabel(/^e-?mail/i).first().fill(PEOPLE[who][0])
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: /^(sign|log) in$/i }).click()
  await expect(page).not.toHaveURL(/login/, { timeout: 30_000 })
  return page
}
const manage = (p: Page) => p.getByRole("link", { name: "Manage AI Blogs" })
const text = (p: Page) => p.getByRole("textbox", { name: "Text of the article" })
const saved = async (p: Page) => {
  await expect(p.locator("[data-save]")).toHaveAttribute("data-dirty", "false", { timeout: 15_000 })
  await expect(p.locator("[data-save]")).toHaveAttribute("data-save", "saved")
}
const over = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const shot = async (p: Page, name: string) => void (process.env.E2E_SHOTS && (await p.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, fullPage: true })))
/** Everything fades in when it is reached, so go through the page once. */
const through = (p: Page) => p.evaluate(async () => {
  for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)) }
  scrollTo(0, 0)
  await new Promise((r) => setTimeout(r, 900))
  // Cards slide in once they are seen, later on a busy computer: look at each until it stands still.
  for (const e of document.querySelectorAll("article")) {
    e.scrollIntoView({ block: "center" })
    for (let i = 0; i < 40 && getComputedStyle(e).transform !== "none"; i++) await new Promise((r) => setTimeout(r, 100))
  }
  scrollTo(0, 0)
})
const accessible = async (p: Page) => {
  const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).include("main").analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`)).toEqual([])
}

test.beforeAll(async ({ browser }) => {
  guest = await (await browser.newContext()).newPage()
  ;[ivy, ada, ben] = [await signIn(browser, "ivy"), await signIn(browser, "ada"), await signIn(browser, "ben")]
})

for (const [w, h] of [[1907, 950], [1280, 800], [1024, 768], [820, 1180], [768, 1024], [390, 844], [320, 640]])
  test(`the page fits at ${w} pixels, without anything moving or overlapping`, async ({ browser }) => {
    const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage()
    const errors: string[] = []
    p.on("console", (m) => void (m.type() === "error" && errors.push(m.text())))
    p.on("pageerror", (e) => void errors.push(e.message))
    await p.addInitScript(() => { (window as any).moved = 0; new PerformanceObserver((l) => l.getEntries().forEach((e: any) => !e.hadRecentInput && ((window as any).moved += e.value))).observe({ type: "layout-shift", buffered: true }) })
    await p.goto(LIST)
    await through(p)
    expect(await over(p)).toBeLessThanOrEqual(0)
    const at = await p.evaluate(() => {
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, r: r.right, b: r.bottom + scrollY, w: r.width, h: r.height } }
      const canvas = document.querySelector("canvas")!
      return { moved: (window as any).moved as number, canvas: box(canvas), hero: box(canvas.parentElement!), text: box(document.querySelector("h1 + p")!), filter: box(document.querySelector("[aria-labelledby=filter-heading]")!), about: box(document.querySelector("[aria-labelledby=about-heading]")!), cards: [...document.querySelectorAll("article")].map(box), header: box(document.querySelector("header a")!) }
    })
    expect(at.moved).toBeLessThan(0.02)
    // The waves belong to the banner, and the text ends above them.
    expect([at.canvas.w, at.canvas.h]).toEqual([at.hero.w, at.hero.h])
    expect(at.text.b).toBeLessThan(at.hero.y + at.hero.h * 0.72)
    expect(at.cards.length).toBe(4)
    for (const c of at.cards) expect([c.x >= 0, c.r <= w]).toEqual([true, true])
    // No two boxes touch.
    const boxes = [at.filter, at.about, ...at.cards]
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b).toBe(false)
    const [first, second] = at.cards
    if (w >= 768) expect(second.y).toBe(first.y)
    else expect(second.y).toBeGreaterThan(first.b)
    if (w >= 1024) expect(at.filter.r).toBeLessThan(first.x)
    else expect([at.filter.b < first.y, at.about.y > at.cards[3].b, first.y < h * 1.25]).toEqual([true, true, true])
    // In line with the header.
    if (w >= 1024) expect(Math.abs(at.filter.x - at.header.x)).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
    if (w === 1280 || w === 390) await accessible(p)
    await shot(p, `ai-${w}`)
    await p.close()
  })

test("topics filter, and the waves stand still for those who want less motion", async () => {
  await guest.goto(LIST)
  await guest.getByRole("button", { name: "Educational" }).click()
  await expect(guest.locator("article")).toHaveCount(2)
  await guest.getByRole("button", { name: "All", exact: true }).click()
  await expect(guest.locator("article")).toHaveCount(4)
  // Counts what is drawn: with less motion one picture and then nothing, otherwise all the time.
  await guest.addInitScript(() => { (window as any).drawn = 0; const stroke = CanvasRenderingContext2D.prototype.stroke; CanvasRenderingContext2D.prototype.stroke = function (...path: any[]) { (window as any).drawn++; return Reflect.apply(stroke, this, path) } })
  const during = async () => {
    await guest.reload()
    await guest.waitForTimeout(1500)
    const before = await guest.evaluate(() => (window as any).drawn as number)
    await guest.waitForTimeout(500)
    return [before, (await guest.evaluate(() => (window as any).drawn as number)) - before]
  }
  const [, moving] = await during()
  expect(moving).toBeGreaterThan(0)
  await guest.emulateMedia({ reducedMotion: "reduce" })
  const [once, still] = await during()
  expect(once).toBeGreaterThan(0)
  expect(still).toBe(0)
  await guest.emulateMedia({ reducedMotion: null })
})

test("only the named administrator sees the button and gets in", async () => {
  for (const p of [guest, ben, ada]) {
    await p.goto(LIST)
    await p.waitForTimeout(1200)
    await expect(manage(p)).toHaveCount(0)
  }
  for (const p of [ben, ada])
    for (const path of ["/admin/aiblogs", "/admin/aiblogs/write"]) {
      await p.goto(path)
      await expect(p.getByRole("heading", { name: "AI Blogs", exact: true })).toHaveCount(0)
      await expect(p.getByRole("textbox", { name: "Title", exact: true })).toHaveCount(0)
    }
  await guest.goto("/admin/aiblogs")
  await expect(guest).toHaveURL(/\/login/)
  expect((await ben.request.post("/api/aiblogs/save", { headers: { origin: "http://localhost:3060" }, data: { id: null, version: 0, key: crypto.randomUUID(), article: { title: "x", subtitle: "", excerpt: "", content: { type: "doc", content: [] }, cover: null, coverAlt: "", category: null, tags: [], references: [], seoTitle: "", seoDescription: "", slug: null } } })).status()).toBe(403)
  await ivy.goto(LIST)
  await expect(manage(ivy)).toBeVisible()
  await shot(ivy, "ai-manage")
  await manage(ivy).click()
  await expect(ivy).toHaveURL(/\/admin\/aiblogs$/)
  await expect(ivy.getByRole("heading", { name: "AI Blogs", exact: true })).toBeVisible()
  await accessible(ivy)
})

test("writing: saves itself, takes a cover, shows a preview in the page's own design", async () => {
  await ivy.goto("/admin/aiblogs")
  await ivy.getByRole("link", { name: "Write an AI blog" }).click()
  await expect(ivy).toHaveURL(/\/admin\/aiblogs\/write$/)
  await ivy.getByRole("textbox", { name: "Title", exact: true }).fill(TITLE)
  await saved(ivy)
  await expect(ivy).toHaveURL(/\/admin\/aiblogs\/[0-9a-f-]{36}$/)
  id = ivy.url().split("/").at(-1)!
  await text(ivy).click()
  await ivy.getByLabel("Paragraph style").selectOption("2")
  await ivy.keyboard.type("What the beacon sees")
  await ivy.keyboard.press("Enter")
  await ivy.keyboard.type(WORDS)
  await ivy.getByRole("button", { name: "Settings", exact: true }).click()
  const b64 = await ivy.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 900; const x = c.getContext("2d")!; x.fillStyle = "#1e3a8a"; x.fillRect(0, 0, 900, 900); x.fillStyle = "#fde68a"; x.fillRect(300, 300, 300, 300); return c.toDataURL("image/jpeg").split(",")[1] })
  await ivy.getByLabel("Choose a cover").setInputFiles({ name: "beacon.jpg", mimeType: "image/jpeg", buffer: Buffer.from(b64, "base64") })
  await ivy.getByLabel("Description for people who can't see it").fill("A yellow square on blue")
  await ivy.getByLabel("Category").selectOption({ label: "Insights" })
  await expect(ivy.getByText(`/research/aiblogs/${SLUG}`)).toBeAttached()
  await saved(ivy)
  await ivy.reload()
  await expect(text(ivy)).toContainText("beacon69")
  await ivy.getByRole("button", { name: "Preview" }).click()
  await expect(ivy.getByRole("heading", { level: 1, name: TITLE })).toBeVisible()
  await expect(ivy.getByAltText("A yellow square on blue")).toBeVisible()
  await through(ivy)
  await shot(ivy, "ai-preview")
  await ivy.getByRole("button", { name: "Edit", exact: true }).click()
  expect((await guest.goto(`${LIST}/${SLUG}`))!.status()).toBe(404)
})

test("published: at once on the page, before the placeholders, and nowhere in the other blog", async () => {
  await guest.goto(LIST)
  await expect(guest.locator("article")).toHaveCount(4)
  await ivy.getByRole("button", { name: "Publish", exact: true }).click()
  await ivy.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click()
  await expect(ivy.getByText("Published. Everyone can read it now.")).toBeVisible()
  await guest.goto(LIST)
  await expect(guest.locator("article")).toHaveCount(5)
  await expect(guest.locator("article").first()).toContainText(TITLE)
  await through(guest)
  await shot(guest, "ai-published")
  await guest.locator("article").first().getByRole("link", { name: TITLE, exact: true }).click()
  await expect(guest).toHaveURL(new RegExp(`${LIST}/${SLUG}$`))
  await expect(guest.getByRole("heading", { name: "What the beacon sees" })).toBeVisible()
  await expect(guest.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${LIST}/${SLUG}$`))
  await through(guest)
  await accessible(guest)
  for (const w of [1280, 820, 390]) {
    await guest.setViewportSize({ width: w, height: 844 })
    expect(await over(guest)).toBeLessThanOrEqual(0)
    await shot(guest, `ai-article-${w}`)
  }
  await guest.goto("/blogs")
  await expect(guest.getByText(TITLE)).toHaveCount(0)
  expect(await (await guest.request.get("/sitemap.xml")).text()).toContain(`${LIST}/${SLUG}`)
  await ivy.goto("/blogs/edit")
  await expect(ivy.getByText(TITLE)).toHaveCount(0)
})

test("the desk on a phone; taken down, it is gone at once", async () => {
  await ivy.setViewportSize({ width: 390, height: 844 })
  await ivy.goto("/admin/aiblogs")
  // While the page streams in, a hidden copy exists for a moment.
  await expect(ivy.getByRole("main").getByText("by Ivy Ink")).toBeVisible()
  await expect(ivy.getByText("by Ivy Ink")).toHaveCount(1)
  expect(await over(ivy)).toBeLessThanOrEqual(0)
  await shot(ivy, "ai-desk-390")
  await ivy.goto(`/admin/aiblogs/${id}`)
  await expect(text(ivy)).toBeVisible()
  expect(await over(ivy)).toBeLessThanOrEqual(0)
  await ivy.goto("/admin/aiblogs")
  await ivy.getByRole("button", { name: "Take down" }).click()
  await ivy.getByRole("dialog").getByRole("button", { name: "Take it down" }).click()
  await expect(ivy.getByText("Taken down")).toBeVisible()
  expect((await guest.goto(`${LIST}/${SLUG}`))!.status()).toBe(404)
  await guest.goto(LIST)
  await expect(guest.locator("article")).toHaveCount(4)
})
