import { expect, it } from "vitest"
import { describeDevice } from "../devices"

it("names the browser and the system, and admits when it can't", () => {
  const seen = (agent: string | null) => describeDevice(agent) && Object.values(describeDevice(agent)!)
  expect(seen("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0")).toEqual(["Edge", "Windows", false])
  expect(seen("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")).toEqual(["Chrome", "Android", true])
  expect(seen("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toEqual(["Safari", "iPhone", true])
  expect(seen("Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0")).toEqual(["Firefox", "Mac", false])
  // How sessions are stored: with the site's name in front.
  expect(seen("Kalyan Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")).toEqual(["Chrome", "Windows", false])
  expect([seen("node"), seen(null)]).toEqual([null, null])
})
