import type { Report } from "./report"

/** A copy without the birth date and without the working that spells it out. The grid itself stays, and so its digits do. */
export function withoutDate(report: Report): Report {
  const bare = <T extends Report["result"]["conductor"]>(x: T): T => ({ ...x, digits: [], steps: [], compound: 0 })
  return { ...report, result: { ...report.result, date: "", digits: [], placed: [], driver: { ...bare(report.result.driver), day: 0 }, conductor: bare(report.result.conductor) } }
}
