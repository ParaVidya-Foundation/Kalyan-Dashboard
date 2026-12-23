import { test as base } from "@playwright/test"

/** Some versions of Chrome on Windows ignore the request to close, and Playwright then waits for ever. The test's own browser is ended instead. */
export const test = base.extend<object, { ended: void }>({
  // The cookie question is answered beforehand (no), so that it covers nothing; tracking.spec.ts is about the question itself.
  context: async ({ context }, run, info) => {
    if (!info.file.endsWith("tracking.spec.ts")) await context.addCookies([{ name: "kalyan-consent", value: "1.0.0", url: "http://localhost:3060" }])
    await run(context)
  },
  ended: [async ({ browser }, use) => {
    await use()
    const session = await browser.newBrowserCDPSession()
    await Promise.race([session.send("Browser.crash").catch(() => {}), new Promise((done) => browser.once("disconnected", done))])
  }, { scope: "worker", auto: true }],
})
