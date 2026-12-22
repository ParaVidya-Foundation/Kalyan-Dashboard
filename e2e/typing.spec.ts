import { expect } from "@playwright/test"
import { test } from "./test"
import { PASSWORD, PEOPLE } from "./people"

/** How long a key takes in an article of 10,000 words: the time from the key to the end of the page's work for it. */
test("typing stays quick in a very long article", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel(/^e-?mail/i).first().fill(PEOPLE.ben[0])
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.locator("form").getByRole("button", { name: /^(sign|log) in$/i }).click()
  await expect(page).not.toHaveURL(/login/)
  await page.goto("/blogs/write")
  const box = page.getByRole("textbox", { name: "Text of the article" })
  await box.click()
  await box.evaluate((el) => {
    const data = new DataTransfer()
    data.setData("text/html", Array.from({ length: 100 }, (_, i) => `<h2>Part ${i}</h2><p>${`harbour${i} lantern `.repeat(49)}</p>`).join(""))
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(page.getByText(/10000 words/)).toBeVisible()
  const ms = await box.evaluate(async () => {
    const times: number[] = []
    for (let i = 0; i < 150; i++) {
      const t = performance.now()
      document.execCommand("insertText", false, "a")
      await new Promise((r) => setTimeout(r))
      times.push(performance.now() - t)
      await new Promise((r) => setTimeout(r, 20))
    }
    return times.sort((a, b) => a - b)
  })
  console.log(`typing, 10,000 words: middle ${ms[75].toFixed(1)} ms, slowest of 20 ${ms[142].toFixed(1)} ms, slowest ${ms[149].toFixed(1)} ms`)
  expect(ms[75]).toBeLessThan(50)
})
