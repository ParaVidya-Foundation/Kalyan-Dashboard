import { describe, expect, it } from "vitest"
import { find, guess } from "../find"

const en = (text: string) => text
const meant = (path: string) => guess(path, en)?.href ?? null

describe("the page somebody may have meant", () => {
  it("sees through typing mistakes, old habits and extra parts", () => {
    expect(meant("/dasha/vimshotari")).toBe("/dasha/vimshottari")
    expect(meant("/panchangam")).toBe("/panchang")
    expect(meant("/match_making")).toBe("/match-making")
    expect(meant("/kundlicloud")).toBe("/KundliCloud")
    expect(meant("/research/zzqx-unknown")).toBe("/research")
    expect(meant("/education/library/zzqx")).toBe("/education/library")
  })
  it("says nothing rather than something silly", () => {
    for (const path of ["/", "/no-such-page-x", "/a/b", "/zzqx", "/%E0%A4%A", "/wp-login.php", "/.env"]) expect([path, meant(path)]).toEqual([path, null])
  })
  it("finds pages outside the tools' menu, and never what isn't built yet", () => {
    expect(find("shop", en)[0].href).toBe("/store")
    expect(find("glossary", en)[0].href).toBe("/education/library")
    expect(find("remedies", en).map((x) => x.href)).not.toContain("/ai/remedies")
    expect(find("  ", en)).toEqual([])
  })
})
