import { test as base } from "@playwright/test"

/** Some versions of Chrome on Windows ignore the request to close, and Playwright then waits for ever. The test's own browser is ended instead. */
export const test = base.extend<object, { ended: void }>({
  ended: [async ({ browser }, use) => {
    await use()
    const session = await browser.newBrowserCDPSession()
    await Promise.race([session.send("Browser.crash").catch(() => {}), new Promise((done) => browser.once("disconnected", done))])
  }, { scope: "worker", auto: true }],
})
