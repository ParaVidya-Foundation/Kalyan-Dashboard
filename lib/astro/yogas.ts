/**
 * Classical yoga and dosha detection from a computed chart (whole-sign houses).
 */
import { EXALTATION, SIGNS, type PlanetId } from "./constants"
import { houseFrom } from "./math"
import type { PlanetPosition, Yoga } from "./types"

const KENDRA = [1, 4, 7, 10]
const TRIKONA = [1, 5, 9]
const DUSTHANA = [6, 8, 12]

interface Ctx {
  asc: number
  p: Record<PlanetId, PlanetPosition>
}

const signOf = (c: Ctx, id: PlanetId) => c.p[id].sign
const houseOf = (c: Ctx, id: PlanetId) => houseFrom(c.asc, c.p[id].sign)
const lordOfHouse = (c: Ctx, house: number) => SIGNS[(c.asc + house - 1) % 12].lord
const isOwnOrExalted = (c: Ctx, id: PlanetId) => c.p[id].dignity === "own" || c.p[id].dignity === "exalted" || c.p[id].dignity === "moolatrikona"

function yoga(name: string, category: Yoga["category"], present: boolean, description: string, planets: PlanetId[] = []): Yoga {
  return { name, category, present, description, planets }
}

export function detectYogas(asc: number, planets: PlanetPosition[]): Yoga[] {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const c: Ctx = { asc, p }
  const out: Yoga[] = []
  const moon = signOf(c, "Moon")
  const sun = signOf(c, "Sun")

  // Gaja Kesari: Jupiter in a kendra from the Moon.
  const jupFromMoon = houseFrom(moon, signOf(c, "Jupiter"))
  out.push(
    yoga("Gaja Kesari", "lunar", KENDRA.includes(jupFromMoon), "Jupiter in a kendra (1, 4, 7, 10) from the Moon: wisdom, reputation and lasting prosperity.", ["Jupiter", "Moon"]),
  )

  out.push(yoga("Budha-Aditya", "solar", signOf(c, "Sun") === signOf(c, "Mercury"), "Sun and Mercury in the same sign: intelligence, communication skill and recognition.", ["Sun", "Mercury"]))

  out.push(yoga("Chandra-Mangala", "dhana", moon === signOf(c, "Mars"), "Moon and Mars together: earning ability through enterprise.", ["Moon", "Mars"]))

  // Pancha Mahapurusha
  const mpy: [PlanetId, string, string][] = [
    ["Mars", "Ruchaka", "courage, leadership, physical strength"],
    ["Mercury", "Bhadra", "intellect, eloquence, commerce"],
    ["Jupiter", "Hamsa", "virtue, learning, spiritual standing"],
    ["Venus", "Malavya", "beauty, luxury, artistic refinement"],
    ["Saturn", "Sasa", "authority, discipline, command over people"],
  ]
  for (const [planet, name, gives] of mpy) {
    const present = KENDRA.includes(houseOf(c, planet)) && isOwnOrExalted(c, planet)
    out.push(yoga(`${name} (Mahapurusha)`, "mahapurusha", present, `${planet} in its own or exaltation sign in a kendra from the Lagna: ${gives}.`, [planet]))
  }

  // Lunar yogas (exclude Sun and nodes)
  const lunarPlanets: PlanetId[] = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
  const in2 = lunarPlanets.filter((x) => houseFrom(moon, signOf(c, x)) === 2)
  const in12 = lunarPlanets.filter((x) => houseFrom(moon, signOf(c, x)) === 12)
  out.push(yoga("Sunapha", "lunar", in2.length > 0 && in12.length === 0, "Planets (other than the Sun) in the 2nd from the Moon: self-earned wealth and intelligence.", in2))
  out.push(yoga("Anapha", "lunar", in12.length > 0 && in2.length === 0, "Planets in the 12th from the Moon: good health, character and renown.", in12))
  out.push(yoga("Durudhara", "lunar", in2.length > 0 && in12.length > 0, "Planets on both sides of the Moon: wealth, comforts and generosity.", [...in2, ...in12]))
  const withMoon = lunarPlanets.filter((x) => signOf(c, x) === moon)
  const kendraFromMoonOrLagna = lunarPlanets.some((x) => KENDRA.includes(houseFrom(moon, signOf(c, x))) || KENDRA.includes(houseOf(c, x)))
  const kemadruma = in2.length === 0 && in12.length === 0 && withMoon.length === 0
  out.push(
    yoga(
      "Kemadruma",
      "dosha",
      kemadruma && !kendraFromMoonOrLagna,
      kemadruma && kendraFromMoonOrLagna
        ? "No planets beside the Moon, but cancelled (Kemadruma bhanga) by planets in kendras."
        : "No planets in the 2nd, 12th or with the Moon: periods of struggle and isolation unless cancelled.",
      ["Moon"],
    ),
  )

  // Solar yogas (exclude Moon and nodes)
  const solarPlanets: PlanetId[] = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
  const s2 = solarPlanets.filter((x) => houseFrom(sun, signOf(c, x)) === 2)
  const s12 = solarPlanets.filter((x) => houseFrom(sun, signOf(c, x)) === 12)
  out.push(yoga("Vesi", "solar", s2.length > 0 && s12.length === 0, "Planets in the 2nd from the Sun: balanced outlook and fortune.", s2))
  out.push(yoga("Vasi", "solar", s12.length > 0 && s2.length === 0, "Planets in the 12th from the Sun: prosperity and generosity.", s12))
  out.push(yoga("Ubhayachari", "solar", s2.length > 0 && s12.length > 0, "Planets on both sides of the Sun: eloquence and status equal to a king.", [...s2, ...s12]))

  // Adhi yoga: benefics in 6, 7, 8 from the Moon.
  const adhi = (["Mercury", "Jupiter", "Venus"] as PlanetId[]).filter((x) => [6, 7, 8].includes(houseFrom(moon, signOf(c, x))))
  out.push(yoga("Adhi", "raja", adhi.length >= 2, "Benefics in the 6th, 7th and 8th from the Moon: leadership, comfort and long life.", adhi))

  // Amala: natural benefic in 10th from Lagna or Moon.
  const amala = (["Mercury", "Jupiter", "Venus"] as PlanetId[]).filter((x) => houseOf(c, x) === 10 || houseFrom(moon, signOf(c, x)) === 10)
  out.push(yoga("Amala", "other", amala.length > 0, "A natural benefic in the 10th from the Lagna or Moon: spotless reputation.", amala))

  // Raja yoga: kendra lord with trikona lord (conjunction or exchange).
  const rajaPairs: string[] = []
  const rajaPlanets = new Set<PlanetId>()
  for (const k of KENDRA) {
    for (const t of TRIKONA) {
      const kl = lordOfHouse(c, k)
      const tl = lordOfHouse(c, t)
      if (kl === tl) {
        if (k !== 1 && t !== 1) {
          rajaPairs.push(`${kl} rules both house ${k} and house ${t} (Yogakaraka)`)
          rajaPlanets.add(kl)
        }
        continue
      }
      const together = signOf(c, kl) === signOf(c, tl)
      const exchange = SIGNS[signOf(c, kl)].lord === tl && SIGNS[signOf(c, tl)].lord === kl
      if (together || exchange) {
        rajaPairs.push(`${kl} (lord of ${k}) ${together ? "with" : "exchanging signs with"} ${tl} (lord of ${t})`)
        rajaPlanets.add(kl)
        rajaPlanets.add(tl)
      }
    }
  }
  out.push(
    yoga(
      "Raja Yoga",
      "raja",
      rajaPairs.length > 0,
      rajaPairs.length > 0 ? Array.from(new Set(rajaPairs)).join("; ") + "." : "Association of kendra and trikona lords: power and success.",
      Array.from(rajaPlanets),
    ),
  )

  // Viparita Raja yoga: lords of 6, 8, 12 placed in 6, 8, 12.
  const viparita = DUSTHANA.filter((h) => DUSTHANA.includes(houseOf(c, lordOfHouse(c, h))))
  out.push(
    yoga(
      "Viparita Raja",
      "raja",
      viparita.length > 0,
      "Lords of dusthanas (6, 8, 12) placed in dusthanas: success arising from adversity.",
      viparita.map((h) => lordOfHouse(c, h)),
    ),
  )

  // Parivartana (sign exchange).
  const sevens: PlanetId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
  const exchanges: string[] = []
  const exchangePlanets: PlanetId[] = []
  for (let i = 0; i < sevens.length; i++) {
    for (let j = i + 1; j < sevens.length; j++) {
      const a = sevens[i]
      const b = sevens[j]
      if (SIGNS[signOf(c, a)].lord === b && SIGNS[signOf(c, b)].lord === a) {
        exchanges.push(`${a} ↔ ${b}`)
        exchangePlanets.push(a, b)
      }
    }
  }
  out.push(
    yoga("Parivartana", "other", exchanges.length > 0, exchanges.length ? `Mutual sign exchange: ${exchanges.join(", ")}.` : "Mutual exchange of signs between two planets.", exchangePlanets),
  )

  // Neecha Bhanga: debilitated planet whose dispositor or exaltation-sign lord is in a kendra from Lagna or Moon.
  const nb: PlanetId[] = []
  for (const x of sevens) {
    if (p[x].dignity !== "debilitated") continue
    const dispositor = SIGNS[signOf(c, x)].lord
    const exaltLord = SIGNS[EXALTATION[x].sign].lord
    const cancels = [dispositor, exaltLord].some((l) => KENDRA.includes(houseOf(c, l)) || KENDRA.includes(houseFrom(moon, signOf(c, l))))
    if (cancels) nb.push(x)
  }
  out.push(yoga("Neecha Bhanga Raja", "raja", nb.length > 0, "Debilitation cancelled by the dispositor or exaltation lord in a kendra: rise after early setbacks.", nb))

  // Kaal Sarp: all seven planets on one side of the Rahu–Ketu axis.
  const rahu = p.Rahu.longitude
  const sides = sevens.map((x) => (p[x].longitude - rahu + 360) % 360 < 180)
  const kaalSarp = sides.every(Boolean) || sides.every((s) => !s)
  out.push(yoga("Kaal Sarp", "dosha", kaalSarp, "All seven planets hemmed between Rahu and Ketu: delays and karmic intensity.", ["Rahu", "Ketu"]))

  return out
}

/** Mangal (Kuja) dosha: Mars in 1, 2, 4, 7, 8 or 12 from Lagna, Moon or Venus. */
export function manglik(asc: number, planets: PlanetPosition[]) {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const bad = [1, 2, 4, 7, 8, 12]
  const mars = p.Mars.sign
  return {
    fromLagna: bad.includes(houseFrom(asc, mars)),
    fromMoon: bad.includes(houseFrom(p.Moon.sign, mars)),
    fromVenus: bad.includes(houseFrom(p.Venus.sign, mars)),
    marsHouse: houseFrom(asc, mars),
  }
}
