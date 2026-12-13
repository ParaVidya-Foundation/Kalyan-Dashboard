/**
 * The 24 compatibility checks of VedAstro's Match Checker, each Good, Neutral or Bad.
 *
 * Kutas, exceptions and the Kuja Dosa units follow VedAstro's MatchReportFactory (MIT licence,
 * © VedAstro, github.com/VedAstro/VedAstro), which follows B.V. Raman's "Muhurtha". The nine
 * chart checks from "Partner's longevity" on are not in its published source: they are
 * written here from the rule stated in VedAstro's table, and `reading` says where that left a choice.
 *
 * Where VedAstro's code contradicts the rule quoted in its own comments, the rule is followed:
 *  - Graha Maitram: the same Moon-sign lord counts as full agreement (its code falls through to Bad);
 *  - Dina: counted between birth stars (its code counts Moon signs);
 *  - Kuja Dosa: an exalted planet gets the exalted units (its code never reaches them).
 * Houses are whole-sign, as everywhere in this engine. Wording about death is softened.
 *
 * These are South Indian rules, so a row can differ from the 36-point Ashtakoota (matching.ts).
 */
import { EXALTATION, NAKSHATRAS, NATURAL_RELATIONS, SIGNS, type PlanetId, type SevenPlanet } from "./constants"
import { YONI_ORDER, YONI_SCORE, southIndianKootas } from "./matching"
import { houseFrom } from "./math"
import { compoundRelation, temporaryRelation } from "./relationships"
import type { BirthChart } from "./types"
import { beneficMap } from "./yogas"

export type CheckResult = "Good" | "Neutral" | "Bad"
export interface MatchCheck {
  id: string
  name: string
  about: string
  result: CheckResult
  info: string
  boy: string
  girl: string
  /** Set when the published rule left something open and the engine chose. */
  reading?: string
}

const SEX = "MMFMFFFMMMFMFFMMFMMMMFFFMFF" // sex of each star's yoni, Ashwini to Revati
const RAJJU = {
  "Siro (head)": "the same head group, traditionally linked with the husband's wellbeing",
  "Kantha (neck)": "the same neck group, traditionally linked with the wife's wellbeing",
  "Nabhi (stomach)": "the same stomach group, traditionally linked with the children's wellbeing",
  "Kati (waist)": "the same waist group, traditionally linked with money troubles",
  "Pada (foot)": "the same foot group, traditionally linked with constant moving",
} as Record<string, string>
/** Signs each Moon sign controls (Vasya Kuta). */
const VASYA: readonly (readonly number[])[] = [[4, 7], [3, 6], [5], [7, 8], [6], [11, 2], [9, 5], [3], [11], [0, 10], [0], [9]]
const TRINE = [1, 5, 9]

function read(chart: BirthChart) {
  const at = Object.fromEntries(chart.planets.map((p) => [p.id, p])) as Record<PlanetId, BirthChart["planets"][number]>
  const benefic = beneficMap(chart.planets)
  const inHouse = (h: number) => chart.planets.filter((p) => p.house === h).map((p) => p.id)
  const aspects = (from: PlanetId, sign: number) => chart.aspects.some((a) => a.from === from && a.toSign === sign)
  /** A benefic joined to the planet or aspecting it. */
  const helped = (id: PlanetId) => chart.planets.some((p) => p.id !== id && benefic[p.id] && (p.sign === at[id].sign || aspects(p.id, at[id].sign)))
  const moon = at.Moon
  return { chart, at, benefic, inHouse, aspects, helped, sign: moon.sign, star: moon.nakshatraIndex, pada: moon.pada, lord: SIGNS[moon.sign].lord, starName: `${moon.nakshatra} ${moon.pada}` }
}
type Side = ReturnType<typeof read>

/** Kuja Dosa units (B.V. Raman): Mars, Saturn, Rahu, Ketu and the Sun in the 2nd, 4th, 7th, 8th or 12th. */
export function kujaUnits(chart: BirthChart): number {
  const { at } = read(chart)
  if (at.Jupiter.house === 1 || at.Venus.house === 1) return 0
  if (at.Mars.sign === at.Jupiter.sign && at.Mars.sign === at.Moon.sign) return 0
  /** House → signs in which Mars gives no dosha; Leo and Aquarius give none anywhere. */
  const exempt: Record<number, number[]> = { 2: [2, 5], 4: [0, 7], 7: [3, 9], 8: [8, 11], 12: [1, 6] }
  let total = 0
  for (const [id, full] of [["Mars", 100], ["Saturn", 75], ["Rahu", 75], ["Ketu", 75], ["Sun", 50]] as const) {
    const p = at[id]
    if (!(p.house in exempt)) continue
    if (id === "Mars" && (exempt[p.house].includes(p.sign) || p.sign === 4 || p.sign === 10)) continue
    total += (full * share(id)) / ([7, 8].includes(p.house) ? 1 : 2)
  }
  return total

  /** Share of the full units by dignity: debilitated 100%, enemy 90%, neutral 80%, friend 70%, own 60%, exalted 50%. */
  function share(id: "Mars" | "Saturn" | "Rahu" | "Ketu" | "Sun"): number {
    const sign = at[id].sign
    if (EXALTATION[id].sign === sign) return 0.5
    if ((EXALTATION[id].sign + 6) % 12 === sign) return 1
    // Rahu and Ketu are judged by the lord of their sign, in the sign where it stands.
    const planet: SevenPlanet = id === "Rahu" || id === "Ketu" ? SIGNS[sign].lord : id
    const host = SIGNS[at[planet].sign].lord
    if (host === planet) return 0.6
    const relation = compoundRelation(NATURAL_RELATIONS[planet][host], temporaryRelation(at[planet].sign, at[host].sign))
    return { "great-friend": 0.7, friend: 0.7, neutral: 0.8, enemy: 0.9, "great-enemy": 0.9 }[relation]
  }
}

export function matchChecks(boyChart: BirthChart, girlChart: BirthChart): MatchCheck[] {
  const [b, g] = [read(boyChart), read(girlChart)]
  const [bn, gn] = [NAKSHATRAS[b.star], NAKSHATRAS[g.star]]
  const signs = { boy: SIGNS[b.sign].name, girl: SIGNS[g.sign].name }
  const stars = { boy: b.starName, girl: g.starName }
  const toBoy = ((b.star - g.star + 27) % 27) + 1
  const toGirl = ((g.star - b.star + 27) % 27) + 1
  const south = Object.fromEntries(southIndianKootas(b.star, g.star).map((k) => [k.id, k]))
  /** VedAstro's neutraliser: the boy's Moon-sign lord is the girl's, or its natural friend. */
  const friendlyLord = b.lord === g.lord || NATURAL_RELATIONS[b.lord][g.lord] === "friend"
  const NEUTRALISED = "not favourable, but neutralised by friendly Moon-sign lords"
  const both = (f: (s: Side) => string) => ({ boy: f(b), girl: f(g) })
  const each = (f: (s: Side) => boolean) => [f(b), f(g)] as const
  const who = (x: readonly [boolean, boolean]) => (x[0] && x[1] ? "both charts" : x[0] ? `${boyChart.input.name}'s chart` : `${girlChart.input.name}'s chart`)

  const maitram = ((): Pick<MatchCheck, "result" | "info"> => {
    if (b.lord === g.lord) return { result: "Good", info: `the same Moon-sign lord, ${b.lord}: full agreement` }
    const pair = [NATURAL_RELATIONS[b.lord][g.lord], NATURAL_RELATIONS[g.lord][b.lord]]
    const has = (r: string) => pair.filter((x) => x === r).length
    if (has("friend") === 2) return { result: "Good", info: "the Moon-sign lords are friends: full agreement" }
    if (has("friend") && has("neutral")) return { result: "Good", info: "one lord is a friend and the other neutral: passable" }
    if (has("neutral") === 2) return { result: "Bad", info: "both lords are neutral: very ordinary" }
    if (has("enemy") === 2) return { result: "Bad", info: "both lords are enemies: to be avoided" }
    return { result: "Bad", info: "no good connection between the Moon-sign lords" }
  })()

  const rasi = ((): Pick<MatchCheck, "result" | "info"> => {
    const d = houseFrom(b.sign, g.sign) // the girl's sign counted from the boy's
    const good: Record<number, string> = { 2: "longevity for the couple", 3: "happiness", 4: "great wealth", 5: "enjoyment and prosperity", 6: "progeny will prosper", 7: "health, agreement and happiness" }
    const bad: Record<number, string> = { 12: "traditionally troublesome", 11: "traditionally linked with sorrow", 10: "traditionally linked with money troubles", 9: "traditionally linked with unhappiness", 8: "traditionally linked with worries over children" }
    const r: Pick<MatchCheck, "result" | "info"> =
      d === 1
        ? b.star < g.star
          ? { result: "Good", info: "same sign, and his star comes before hers: a happy marriage" }
          : { result: "Bad", info: b.star === g.star ? "same sign and the same star" : "same sign, and her star comes before his" }
        : good[d]
          ? { result: "Good", info: `her sign is ${d === 2 ? "2nd" : d === 3 ? "3rd" : `${d}th`} from his: ${good[d]}` }
          : { result: "Bad", info: `his sign is ${14 - d === 2 ? "2nd" : 14 - d === 3 ? "3rd" : `${14 - d}th`} from hers: ${bad[d]}` }
    return r.result === "Bad" && friendlyLord ? { result: "Neutral", info: NEUTRALISED } : r
  })()

  const dinaLeft = toBoy % 9
  const dina = [0, 2, 4, 6, 8].includes(dinaLeft)
  const mahendra = south.mahendra.agrees

  const [bg, gg] = [SEX[b.star], SEX[g.star]]
  const yoniGrade = YONI_SCORE[YONI_ORDER.indexOf(bn.yoni)][YONI_ORDER.indexOf(gn.yoni)]
  const yoni = ((): Pick<MatchCheck, "result" | "info"> => {
    if (yoniGrade <= 2) return { result: "Bad", info: "the animals don't get along" }
    if (bg === "M" && gg === "M") return { result: "Bad", info: "both stars are male: frequent quarrels" }
    if (bn.yoni === gn.yoni) return bg !== gg ? { result: "Good", info: "the same animal, male and female: the fullest harmony" } : { result: "Good", info: "not perfect, better than normal" }
    return { result: "Good", info: bg === gg ? "friendly animals, both female: fair happiness and agreement" : "friendly animals: passable, not the best" }
  })()

  const guna = ((): Pick<MatchCheck, "result" | "info"> => {
    if (bn.gana === gn.gana) return { result: "Good", info: `both are ${bn.gana}` }
    if (toGirl > 14) return { result: "Neutral", info: "different temperaments, set aside because her star is beyond the 14th from his" }
    if (gn.gana === "Rakshasa") return { result: "Bad", info: `${bn.gana} and Rakshasa: needs other neutralising factors` }
    if (bn.gana === "Rakshasa") return { result: "Bad", info: `Rakshasa and ${gn.gana}: only passable` }
    return { result: "Bad", info: "different temperaments: quarrels are likely" }
  })()

  // Varna as in the 36 points: water Brahmin, fire Kshatriya, earth Vaishya, air Shudra.
  const VARNA = [["Kshatriya", 3], ["Vaishya", 2], ["Shudra", 1], ["Brahmin", 4]] as const
  const [bv, gv] = [VARNA[b.sign % 4], VARNA[g.sign % 4]]

  const controls = [VASYA[b.sign].includes(g.sign), VASYA[g.sign].includes(b.sign)]
  const sameNadi = bn.nadi === gn.nadi
  const nadiName = (n: number) => ["Vata (wind)", "Pitta (bile)", "Kapha (phlegm)"][n]

  let rajju: Pick<MatchCheck, "result" | "info"> = south.rajju.agrees ? { result: "Good", info: "the two stars are in different groups" } : { result: "Bad", info: "" }
  const [bRajju, gRajju] = south.rajju.detail.replace("Boy: ", "").split("; girl: ")
  if (!south.rajju.agrees) rajju = maitram.result === "Good" && rasi.result === "Good" && dina && mahendra ? { result: "Neutral", info: "the same group, neutralised by good Graha Maitram, Rasi, Dina and Mahendra" } : { result: "Bad", info: RAJJU[bRajju] }

  let nadi: Pick<MatchCheck, "result" | "info"> = { result: "Good", info: "different types: good agreement between the couple" }
  if (sameNadi) nadi = friendlyLord ? { result: "Neutral", info: NEUTRALISED } : rasi.result === "Good" && rajju.result === "Good" ? { result: "Neutral", info: "the same type, neutralised by good Rasi Kuta and Rajju" } : { result: "Bad", info: "the same type; they should differ" }

  // VedAstro accepts a count of 9 itself; the Narada Purana check in matching.ts wants more than 9.
  const stree: Pick<MatchCheck, "result" | "info"> =
    toBoy >= 9 ? { result: "Good", info: `his star is ${toBoy} from hers: 9 or more` } : rasi.result === "Good" && maitram.result === "Good" ? { result: "Neutral", info: `his star is only ${toBoy} from hers, neutralised by good Rasi Kuta and Graha Maitram` } : { result: "Bad", info: `his star is only ${toBoy} from hers: fewer than 9` }

  const [bk, gk] = [kujaUnits(boyChart), kujaUnits(girlChart)]
  const kuja: Pick<MatchCheck, "result" | "info"> =
    Math.abs(bk - gk) <= 5
      ? { result: "Good", info: bk + gk === 0 ? "neither chart has this dosha" : "the dosha in both charts is equal or close" }
      : gk > bk
        ? { result: "Bad", info: "her chart has more dosha than his" }
        : bk - gk < gk * 0.25
          ? { result: "Good", info: "passable: his dosha exceeds hers by less than 25%" }
          : { result: "Bad", info: "his dosha exceeds hers by 25% or more" }

  // Four star quarters said to trouble the in-laws. Moola's applies to either person, the rest to the girl.
  const trouble = [
    (b.star === 18 && b.pada === 1) || (g.star === 18 && g.pada === 1) ? "Moola, 1st quarter: traditionally linked with the father-in-law" : "",
    g.star === 8 && g.pada === 1 ? "Ashlesha, 1st quarter: traditionally linked with the husband's mother" : "",
    g.star === 17 && g.pada === 1 ? "Jyeshtha, 1st quarter: traditionally linked with the husband's elder brother" : "",
    g.star === 15 && g.pada === 4 ? "Vishakha, 4th quarter: traditionally linked with the husband's younger brother" : "",
  ].filter(Boolean)

  const energy = (s: Side) => {
    const seventh = s.inHouse(7)
    const strong = seventh.includes("Mars") && seventh.includes("Venus")
    const mild = seventh.includes("Mercury") || seventh.includes("Jupiter")
    return strong && mild ? "mixed" : strong ? "strong" : mild ? "mild" : "average"
  }
  const [be, ge] = [energy(b), energy(g)]
  const opposite = (be === "strong" && ge === "mild") || (be === "mild" && ge === "strong")

  const malefics = (s: Side, h: number) => s.inHouse(h).filter((x) => !s.benefic[x])
  const afflicted = each((s) => malefics(s, 2).length > 0 && malefics(s, 7).length > 0)

  const trines = (["Venus", "Mars", "Jupiter"] as const).filter((id) => TRINE.includes(houseFrom(b.at[id].sign, g.at[id].sign)))
  const apart = (id: PlanetId, other: PlanetId = id) => houseFrom(b.at[id].sign, g.at[other].sign)
  const twelfth = (d: number) => d === 2 || d === 12
  const suns = !twelfth(apart("Sun"))
  const moons = !twelfth(apart("Moon"))
  const marsVenus = [twelfth(apart("Mars", "Venus")), twelfth(apart("Venus", "Mars"))]
  const linked = marsVenus[0] || marsVenus[1]
  const venusSaturn = [b.at.Venus.sign === g.at.Saturn.sign, g.at.Venus.sign === b.at.Saturn.sign]
  const bareMars = each((s) => s.at.Mars.house === 7 && !s.helped("Mars"))
  const saturnSeventh = each((s) => s.at.Saturn.house === 7)
  const fourth = (s: Side) => malefics(s, 4).filter((x) => !s.helped(x))
  const hardFourth = each((s) => fourth(s).length > 0)
  const saturnEighth = each((s) => s.at.Saturn.house === 8 && [4, 8].includes(houseFrom(s.at.Mars.sign, s.at.Saturn.sign)))
  const house = (id: PlanetId) => both((s) => `${id} in house ${s.at[id].house}`)
  const inSigns = (...ids: PlanetId[]) => both((s) => ids.map((id) => `${id} ${s.at[id].signName}`).join(", "))
  const list = (xs: readonly string[]) => xs.join(", ") || "none"

  return [
    { id: "graha-maitram", name: "Graha Maitram", about: "Happiness and mental compatibility (important)", ...maitram, ...both((s) => `${SIGNS[s.sign].name} (${s.lord})`) },
    { id: "rajju", name: "Rajju", about: "Strength and duration of married life (important)", ...rajju, boy: bRajju, girl: gRajju },
    { id: "nadi", name: "Nadi Kuta", about: "Nervous energy compatibility (important)", ...nadi, boy: nadiName(bn.nadi), girl: nadiName(gn.nadi) },
    { id: "vasya", name: "Vasya Kuta", about: "Degree of magnetic control", result: controls[0] || controls[1] ? "Good" : "Bad", info: controls[0] ? "he attracts her" : controls[1] ? "she attracts him" : "neither controls the other", ...signs },
    { id: "dina", name: "Dina Kuta", about: "Day-to-day living compatibility", result: dina ? "Good" : "Bad", info: `his star is ${toBoy} from hers; the remainder by 9 is ${dinaLeft}`, ...stars },
    { id: "guna", name: "Guna Kuta", about: "Temperament and character compatibility", ...guna, boy: bn.gana, girl: gn.gana },
    { id: "mahendra", name: "Mahendra", about: "Wellbeing and longevity", result: mahendra ? "Good" : "Bad", info: mahendra ? `supports wellbeing and longevity, count ${toBoy}` : `no added wellbeing or longevity, count ${toBoy}`, ...stars },
    { id: "stree-deergha", name: "Stree Deergha", about: "Wellbeing, longevity and prosperity", ...stree, ...stars },
    { id: "rasi", name: "Rasi Kuta", about: "Moon-sign compatibility", ...rasi, ...signs },
    { id: "vedha", name: "Vedha", about: "Birth star compatibility", result: south.vedha.agrees ? "Good" : "Bad", info: south.vedha.agrees ? "the two stars are not hostile" : "the two stars obstruct each other", boy: bn.name, girl: gn.name },
    { id: "varna", name: "Varna", about: "Spiritual and ego compatibility", result: bv[1] >= gv[1] ? "Good" : "Bad", info: bv[1] >= gv[1] ? "his varna is the same as hers or higher" : "her varna is higher than his", boy: bv[0], girl: gv[0] },
    { id: "yoni", name: "Yoni Kuta", about: "Intimate compatibility", ...yoni, boy: `${bn.yoni} (${bg === "M" ? "male" : "female"})`, girl: `${gn.yoni} (${gg === "M" ? "male" : "female"})` },
    { id: "kuja", name: "Kuja Dosa", about: "Mangal dosha in units; the two charts should be close", ...kuja, boy: String(bk), girl: String(gk) },
    { id: "bad-constellation", name: "Bad Constellation", about: "Star quarters said to trouble the in-laws", result: trouble.length ? "Bad" : "Good", info: trouble.join("; ") || "none in either chart", ...stars },
    { id: "sex-energy", name: "Sex Energy", about: "Physical compatibility from planets in the 7th house", result: opposite ? "Bad" : be === ge && (be === "strong" || be === "mild") ? "Good" : "Neutral", info: opposite ? "one chart shows strong desire and the other mild" : be === ge && be !== "average" && be !== "mixed" ? `both charts show ${be} desire` : "nothing strongly for or against", boy: list(b.inHouse(7)), girl: list(g.inHouse(7)) },
    { id: "partners-longevity", name: "Partner's Longevity", about: "Malefics in both the 2nd and 7th houses, unless both charts are alike", result: afflicted[0] && afflicted[1] ? "Good" : afflicted[0] || afflicted[1] ? "Bad" : "Neutral", info: afflicted[0] && afflicted[1] ? "both charts are alike, so it is balanced" : afflicted[0] || afflicted[1] ? `malefics in both houses in ${who(afflicted)} only` : "neither chart has malefics in both houses", ...both((s) => `2nd: ${list(malefics(s, 2))}; 7th: ${list(malefics(s, 7))}`) },
    { id: "trine-harmony", name: "Planetary Trine Harmony", about: "Venus, Mars and Jupiter in trine (1/5/9) between the charts", result: trines.length ? "Good" : "Bad", info: trines.length ? `${trines.join(", ")} in trine between the charts` : "none of the three is in trine between the charts", ...inSigns("Venus", "Mars", "Jupiter"), reading: "Each planet is compared with the same planet in the other chart" },
    { id: "sun-moon", name: "Sun Moon Harmony", about: "Sun to Sun and Moon to Moon (avoid 2nd and 12th)", result: suns && moons ? "Good" : "Bad", info: suns && moons ? "strong attachment: neither pair is in the 2nd or 12th" : `the ${!suns && !moons ? "Suns and the Moons are" : !suns ? "Suns are" : "Moons are"} in the 2nd and 12th from each other`, ...inSigns("Sun", "Moon") },
    { id: "mars-seventh", name: "Mars in the Seventh", about: "Mars in the 7th without benefic aspect: quarrels", result: bareMars[0] || bareMars[1] ? "Bad" : "Neutral", info: bareMars[0] || bareMars[1] ? `unsupported Mars in the 7th in ${who(bareMars)}` : "no unsupported Mars in the 7th", ...house("Mars") },
    { id: "mars-venus-twelfth", name: "Mars Venus Twelfth", about: "Mars and Venus in the 2nd/12th, set against Sun and Moon harmony", result: linked && !(suns && moons) ? "Bad" : "Neutral", info: !linked ? "no 2nd/12th link between one's Mars and the other's Venus" : suns && moons ? "a 2nd/12th link, balanced by Sun and Moon harmony" : "a 2nd/12th link with no Sun and Moon harmony to balance it", ...inSigns("Mars", "Venus"), reading: "VedAstro's table shows this row empty; the rule is read from its description" },
    { id: "venus-saturn", name: "Venus Saturn Connection", about: "One's Venus in the other's Saturn sign: serious, industrious", result: venusSaturn[0] || venusSaturn[1] ? "Good" : "Neutral", info: venusSaturn[0] || venusSaturn[1] ? "one's Venus shares the other's Saturn sign: a serious, hard-working bond" : "neither Venus shares the other's Saturn sign", ...inSigns("Venus", "Saturn"), reading: "Counted as Good; the published table doesn't show a positive case" },
    { id: "saturn-seventh", name: "Saturn in the Seventh", about: "Stability, with some coldness", result: "Neutral", info: saturnSeventh[0] || saturnSeventh[1] ? `Saturn in the 7th in ${who(saturnSeventh)}: stability, with some coldness` : "Saturn is not in the 7th in either chart", ...house("Saturn") },
    { id: "malefic-fourth", name: "Malefic in the Fourth", about: "A malefic in the 4th house unless neutralised", result: hardFourth[0] || hardFourth[1] ? "Bad" : "Neutral", info: hardFourth[0] || hardFourth[1] ? `an unneutralised malefic in the 4th in ${who(hardFourth)}` : "no unneutralised malefic in the 4th", ...both((s) => `4th: ${list(s.inHouse(4))}`), reading: "Neutralised means joined or aspected by a benefic; strength isn't weighed" },
    { id: "saturn-eighth", name: "Saturn in the Eighth, aspected by Mars", about: "By Mars's 4th or 8th aspect: poor understanding", result: saturnEighth[0] || saturnEighth[1] ? "Bad" : "Neutral", info: saturnEighth[0] || saturnEighth[1] ? `found in ${who(saturnEighth)}` : "not found in either chart", ...house("Saturn") },
  ]
}
