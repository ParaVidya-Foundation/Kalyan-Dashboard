export type DeviceSession = { id: string; agent: string | null; since: string; seen: string; current: boolean }

const BROWSERS: [RegExp, string][] = [[/Edg(e|A|iOS)?\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/SamsungBrowser\//, "Samsung Internet"], [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]]
const SYSTEMS: [RegExp, string][] = [[/iPhone|iPod/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/CrOS/, "ChromeOS"], [/Mac OS X|Macintosh/, "Mac"], [/Linux/, "Linux"]]

/** Browser and system from a User-Agent, as far as it says. Null for one that names neither, such as a session from before browsers were noted. */
export function describeDevice(agent: string | null): { browser: string | null; system: string | null; phone: boolean } | null {
  const find = (list: [RegExp, string][]) => list.find(([test]) => test.test(agent ?? ""))?.[1] ?? null
  const [browser, system] = [find(BROWSERS), find(SYSTEMS)]
  return browser || system ? { browser, system, phone: /iPhone|iPod|iPad|Android/.test(agent ?? "") } : null
}
