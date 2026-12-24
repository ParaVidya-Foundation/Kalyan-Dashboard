/**
 * Entries built from the engine's own tables (lib/astro/constants.ts), so the library and the
 * calculations can never disagree about a lord, an exaltation degree or a nakshatra's deity.
 * Each entry adds hand-written meaning and application on top of those facts.
 */
import {
  COMBUSTION_ORB,
  EXALTATION,
  MOOLATRIKONA,
  NAKSHATRAS,
  NATURAL_RELATIONS,
  PLANET_IDS,
  SIGNS,
  SEVEN_PLANETS,
  VIMSHOTTARI_YEARS,
  type PlanetId,
} from "@/lib/astro/constants"
import type { EntryInput, Reference } from "../types"

import { PLANET_SLUG, signSlugAt as SIGN_SLUG, nakshatraSlug } from "../slugs"

export const planetSlug = (p: PlanetId) => PLANET_SLUG[p]
const planetLink = (p: PlanetId) => `[[${PLANET_SLUG[p]}|${p}]]`
const deg = (d: number) => `${d}°`
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)

const bphs = (chapter: string, note?: string): Reference => ({ source: "bphs", kind: "classical", chapter, note, checked: false })
const mw = (note: string): Reference => ({ source: "monier-williams", kind: "modern", note, checked: false })

// ---------------------------------------------------------------- grahas

type GrahaText = {
  devanagari: string
  iast: string
  english: string
  aliases: string[]
  short: string
  meaning: string
  etymology?: string
  karakatva: string
  nature: string
  gender?: string
  guna?: string
  direction: string
  extra?: Partial<EntryInput>
}

const GRAHA: Record<PlanetId, GrahaText> = {
  Sun: {
    devanagari: "सूर्य", iast: "sūrya", english: "the Sun", aliases: ["Sun", "Ravi", "Aditya", "Surya graha"],
    short: "The Sun: the soul, vitality, authority and the father. The king among the grahas.",
    meaning: "Surya is the Sun, counted as a graha in Jyotisha. It signifies the self (atma), vitality, rank, government and the father. In the planetary cabinet the classical texts make the Sun the king, with the [[chandra|Moon]] as queen.",
    etymology: "Sanskrit sūrya, the Sun; also called Ravi and Āditya (son of Aditi).",
    karakatva: "soul, father, vitality, authority, government", nature: "Natural malefic (krura), though mild compared with Saturn, Mars and the nodes.",
    gender: "Male", guna: "Sattva", direction: "East",
  },
  Moon: {
    devanagari: "चन्द्र", iast: "candra", english: "the Moon", aliases: ["Moon", "Soma", "Chandra graha", "Chandrama"],
    short: "The Moon: the mind, emotions and the mother. Its sign is your Rashi; its nakshatra starts your dashas.",
    meaning: "Chandra is the Moon. It signifies the mind (manas), feeling, the mother and public life. Its sign at birth is the person's [[rashi|Rashi]] (Moon sign), its [[nakshatra]] is the birth star, and it starts the [[vimshottari-dasha|Vimshottari]] sequence.",
    etymology: "From the root cand, to shine; candra means shining, and then the Moon.",
    karakatva: "mind, mother, emotions, public, fluids", nature: "Benefic when waxing and bright; counted as malefic when waning and close to the Sun. Where that line is drawn varies by text.",
    gender: "Female", guna: "Sattva", direction: "North-west",
  },
  Mars: {
    devanagari: "मङ्गल", iast: "maṅgala", english: "Mars", aliases: ["Mars", "Kuja", "Bhauma", "Angaraka", "Mangal"],
    short: "Mars: energy, courage, conflict, siblings and land. The commander of the planetary cabinet.",
    meaning: "Mangala is Mars. It signifies courage, physical strength, younger siblings, land and property, accidents and surgery. Mars aspects the 4th and 8th houses from itself as well as the 7th (see [[graha-drishti]]). It is the planet behind [[mangal-dosha]].",
    etymology: "Maṅgala means auspicious, a euphemistic name. Kuja and Bhauma both mean born of the Earth (ku, bhūmi).",
    karakatva: "courage, siblings, land, energy, injury", nature: "Natural malefic.",
    gender: "Male", guna: "Tamas", direction: "South",
  },
  Mercury: {
    devanagari: "बुध", iast: "budha", english: "Mercury", aliases: ["Mercury", "Budh", "Saumya"],
    short: "Mercury: intellect, speech, trade and learning. The prince of the planetary cabinet.",
    meaning: "Budha is Mercury. It signifies intelligence, speech and writing, commerce, calculation and adaptability. It is benefic by nature, but takes on the nature of the grahas it is joined with.",
    etymology: "From the root budh, to wake, to know; budha means wise, awake.",
    karakatva: "intellect, speech, trade, maternal uncles, skill", nature: "Benefic when alone or with benefics; malefic when joined with malefics.",
    gender: "Neuter", guna: "Rajas", direction: "North",
  },
  Jupiter: {
    devanagari: "गुरु", iast: "guru", english: "Jupiter", aliases: ["Jupiter", "Brihaspati", "Guru graha", "Deva Guru"],
    short: "Jupiter: wisdom, teachers, children, dharma and wealth. The greatest natural benefic.",
    meaning: "Guru (Brihaspati) is Jupiter, the preceptor of the gods. It signifies knowledge, teachers and elders, children, dharma, faith and wealth. It aspects the 5th and 9th houses from itself as well as the 7th (see [[graha-drishti]]).",
    etymology: "Guru means heavy, weighty, and so venerable, a teacher. Bṛhaspati is lord (pati) of prayer or sacred speech (bṛh).",
    karakatva: "wisdom, children, teacher, dharma, wealth, husband (in a woman's chart, by common practice)", nature: "Natural benefic.",
    gender: "Male", guna: "Sattva", direction: "North-east",
  },
  Venus: {
    devanagari: "शुक्र", iast: "śukra", english: "Venus", aliases: ["Venus", "Shukracharya", "Bhrigu", "Sukra"],
    short: "Venus: love, marriage, beauty, comfort and the arts. The preceptor of the asuras.",
    meaning: "Shukra is Venus, the teacher of the asuras. It signifies marriage and the spouse, pleasure, beauty, the arts, vehicles and luxuries.",
    etymology: "Śukra means bright, clear, pure.",
    karakatva: "spouse, love, beauty, vehicles, arts, comforts", nature: "Natural benefic.",
    gender: "Female", guna: "Rajas", direction: "South-east",
  },
  Saturn: {
    devanagari: "शनि", iast: "śani", english: "Saturn", aliases: ["Saturn", "Shanaishchara", "Manda", "Sani", "Shani dev"],
    short: "Saturn: time, discipline, labour, delay and longevity. The servant of the planetary cabinet.",
    meaning: "Shani is Saturn, the slowest of the visible grahas. It signifies longevity, hard work, servants and labourers, sorrow, delay, the old and the poor. It aspects the 3rd and 10th houses from itself as well as the 7th (see [[graha-drishti]]). Its transit over the Moon is [[sade-sati]].",
    etymology: "Śani and Śanaiścara mean the slow mover (śanaiḥ, slowly). Manda also means slow.",
    karakatva: "longevity, labour, sorrow, delay, servants, discipline", nature: "Natural malefic.",
    gender: "Neuter", guna: "Tamas", direction: "West",
  },
  Rahu: {
    devanagari: "राहु", iast: "rāhu", english: "the Moon's north node", aliases: ["North Node", "Dragon's Head", "Rahu graha"],
    short: "Rahu: the Moon's north node, a shadow planet. Obsession, foreign things and sudden events.",
    meaning: "Rahu is the ascending (north) lunar node: one of the two points where the Moon's path crosses the ecliptic. It has no body, so it is called a shadow planet (chaya graha). Eclipses happen near the nodes, and myth makes Rahu the head of the demon who swallows the Sun and Moon. It signifies desire, the foreign and unconventional, and sudden events.",
    karakatva: "obsession, foreigners, sudden events, maternal grandfather (by some lists)", nature: "Natural malefic.",
    direction: "South-west",
    extra: {
      derivation: "Rahu moves backwards through the zodiac, about 19 years per round. Kalyan can use the mean node (smooth average) or the true node (with the Moon's wobbles); see Settings. [[ketu|Ketu]] is always exactly opposite.",
      traditions: "Its exaltation sign is disputed. Many modern astrologers use Taurus (as Kalyan's tables do), others Gemini. Whether the nodes aspect the 5th and 9th houses is also disputed: BPHS as printed gives them no special aspects in some editions.",
      status: "uncertain",
      tool: "/calculations/shadow-planets",
    },
  },
  Ketu: {
    devanagari: "केतु", iast: "ketu", english: "the Moon's south node", aliases: ["South Node", "Dragon's Tail", "Ketu graha"],
    short: "Ketu: the Moon's south node, a shadow planet. Detachment, loss, insight and moksha.",
    meaning: "Ketu is the descending (south) lunar node, always opposite [[rahu|Rahu]]. Myth makes it the demon's headless body. It signifies detachment, sudden loss, spiritual insight and liberation (moksha).",
    etymology: "Ketu means a bright appearance, a banner, and also a comet.",
    karakatva: "detachment, moksha, loss, insight", nature: "Natural malefic.",
    direction: "—",
    extra: {
      traditions: "Its exaltation sign is disputed (Scorpio as in Kalyan's tables, or Sagittarius).",
      status: "uncertain",
      tool: "/calculations/shadow-planets",
    },
  },
}

const ownSigns = (p: PlanetId) => SIGNS.filter((s) => s.lord === p).map((s) => s.index)

function grahaEntry(p: PlanetId): EntryInput {
  const g = GRAHA[p]
  const ex = EXALTATION[p]
  const deb = (ex.sign + 6) % 12
  const mt = MOOLATRIKONA[p]
  const own = ownSigns(p)
  const rel = (p !== "Rahu" && p !== "Ketu") ? NATURAL_RELATIONS[p] : null
  const of = (kind: string) => (rel ? SEVEN_PLANETS.filter((q) => q !== p && rel[q] === kind) : [])
  const orb = COMBUSTION_ORB[p]
  const facts: [string, string][] = [
    ["Signifies", g.karakatva],
    ["Nature", g.nature],
    ...(own.length ? [["Own sign", own.map((i) => SIGNS[i].sanskrit).join(", ")] as [string, string]] : []),
    ["Exaltation", `${SIGNS[ex.sign].sanskrit}, deepest at ${deg(ex.degree)}`],
    ["Debilitation", `${SIGNS[deb].sanskrit}, deepest at ${deg(ex.degree)}`],
    ...(mt ? [["Moolatrikona", `${SIGNS[mt.sign].sanskrit} ${deg(mt.from)}–${deg(mt.to)}`] as [string, string]] : []),
    ...(rel ? [["Friends", list(of("friend")) || "—"], ["Neutral", list(of("neutral")) || "—"], ["Enemies", list(of("enemy")) || "—"]] as [string, string][] : []),
    ["Vimshottari period", `${VIMSHOTTARI_YEARS[p]} years`],
    ...(g.gender ? [["Gender", g.gender] as [string, string]] : []),
    ...(g.guna ? [["Guna", g.guna] as [string, string]] : []),
    ["Direction", g.direction],
    ...(orb ? [["Combust within", orb[0] === orb[1] ? `${deg(orb[0])} of the Sun` : `${deg(orb[0])} of the Sun (${deg(orb[1])} when retrograde)`] as [string, string]] : []),
  ]
  const node = p === "Rahu" || p === "Ketu"
  return {
    slug: PLANET_SLUG[p],
    term: PLANET_SLUG[p][0].toUpperCase() + PLANET_SLUG[p].slice(1),
    devanagari: g.devanagari,
    iast: g.iast,
    english: g.english,
    category: "grahas",
    level: "beginner",
    aliases: g.aliases,
    tags: node ? ["shadow planet", "node"] : ["planet"],
    short: g.short,
    meaning: g.meaning,
    etymology: g.etymology,
    application: `Judge ${p} by its sign and [[dignity]], the [[bhava|houses]] it occupies and rules, the grahas it joins and that [[graha-drishti|aspect]] it, its strength ([[shadbala]]) and its place in the [[navamsha]]. Its themes come forward in its own [[mahadasha]] and [[antardasha]].`,
    examples: own.length
      ? [`For an Aries rising chart, ${p} rules the ${own.map((i) => ordinal(((i - 0 + 12) % 12) + 1)).join(" and ")} house${own.length > 1 ? "s" : ""}, so those houses' matters are tied to wherever ${p} sits.`]
      : [],
    related: ["graha", "navagraha", "dignity", "naisargika-karaka", ...(node ? ["chaya-graha", node && p === "Rahu" ? "ketu" : "rahu"] : ["uchcha", "neecha", "moolatrikona", "naisargika-maitri"])],
    references: [
      bphs("Ch. 3, planetary characters (Grahagunasvarupa)", "Natures, castes, gunas, directions and bodily parts of the grahas."),
      bphs("Ch. 32, karakas", "Natural significations of the grahas."),
      ...(g.etymology ? [mw("Meaning of the name.")] : []),
    ],
    tool: "/charts/planets",
    facts,
    ...g.extra,
  }
}

const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`

// ---------------------------------------------------------------- rashis

const SIGN_TEXT: { meaning: string; symbol: string; nameMeaning: string; rising: "head" | "back" | "both" }[] = [
  { nameMeaning: "ram", symbol: "A ram", rising: "back", meaning: "The first sign, beginning at the start of the sidereal zodiac. Fiery, movable and odd: quick to start, direct, energetic." },
  { nameMeaning: "bull", symbol: "A bull", rising: "back", meaning: "A fixed earth sign: steady, sensual, enduring, fond of comfort and possessions." },
  { nameMeaning: "a pair, a couple", symbol: "A couple, man and woman", rising: "head", meaning: "A dual air sign: communicative, curious, skilled with words and hands." },
  { nameMeaning: "crab", symbol: "A crab", rising: "back", meaning: "A movable water sign: protective, emotional, attached to home and mother." },
  { nameMeaning: "lion", symbol: "A lion", rising: "head", meaning: "A fixed fire sign: proud, generous, commanding. The Sun's own sign." },
  { nameMeaning: "maiden", symbol: "A maiden in a boat, holding grain and fire (descriptions vary)", rising: "head", meaning: "A dual earth sign: analytical, discriminating, service-minded." },
  { nameMeaning: "balance, scales", symbol: "A person holding scales", rising: "head", meaning: "A movable air sign: balance, trade, partnership and fairness." },
  { nameMeaning: "scorpion", symbol: "A scorpion", rising: "head", meaning: "A fixed water sign: intense, secretive, persistent." },
  { nameMeaning: "bow", symbol: "An archer whose lower body is a horse", rising: "back", meaning: "A dual fire sign: principled, adventurous, drawn to dharma and higher learning." },
  { nameMeaning: "a sea creature (makara)", symbol: "A makara: a creature with the head of a deer and the body of a crocodile or fish (descriptions vary)", rising: "back", meaning: "A movable earth sign: practical, ambitious, patient and hard-working." },
  { nameMeaning: "pot, water jar", symbol: "A person carrying a pot", rising: "head", meaning: "A fixed air sign: thoughtful, humanitarian, unconventional." },
  { nameMeaning: "fish", symbol: "Two fish, head to tail", rising: "both", meaning: "A dual water sign, the last of the zodiac: imaginative, compassionate, spiritual." },
]
const RISING = { head: "Shirshodaya (rises head first)", back: "Prishthodaya (rises back first)", both: "Ubhayodaya (rises both ways)" }
const DIRECTIONS = ["East", "South", "West", "North"]
const DEVANAGARI_SIGNS = ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुम्भ", "मीन"]
const IAST_SIGNS = ["meṣa", "vṛṣabha", "mithuna", "karka", "siṃha", "kanyā", "tulā", "vṛścika", "dhanus", "makara", "kumbha", "mīna"]

function rashiEntry(i: number): EntryInput {
  const s = SIGNS[i]
  const t = SIGN_TEXT[i]
  const exalted = PLANET_IDS.filter((p) => EXALTATION[p].sign === i && p !== "Rahu" && p !== "Ketu")
  const debilitated = PLANET_IDS.filter((p) => (EXALTATION[p].sign + 6) % 12 === i && p !== "Rahu" && p !== "Ketu")
  const mtHere = SEVEN_PLANETS.filter((p) => MOOLATRIKONA[p]?.sign === i)
  const naks = NAKSHATRAS.filter((n) => {
    const start = n.index * (360 / 27)
    const end = start + 360 / 27
    return start < (i + 1) * 30 && end > i * 30
  }).map((n) => n.name)
  return {
    slug: SIGN_SLUG(i),
    term: s.sanskrit,
    devanagari: DEVANAGARI_SIGNS[i],
    iast: IAST_SIGNS[i],
    english: s.name,
    category: "rashis",
    level: "beginner",
    aliases: [s.name, s.abbr, ...(s.sanskrit === "Karka" ? ["Karkata", "Kark"] : []), ...(s.sanskrit === "Vrishabha" ? ["Vrishabh", "Vrisha"] : []), ...(s.sanskrit === "Vrishchika" ? ["Vrischik"] : []), ...(s.sanskrit === "Meena" ? ["Mina"] : [])],
    tags: ["sign", s.element, s.modality],
    short: `${s.sanskrit} (${s.name}) is the ${ordinal(i + 1)} sign, ${(i * 30)}°–${(i + 1) * 30}° of the sidereal zodiac, ruled by ${s.lord}.`,
    meaning: `${s.sanskrit} is the ${ordinal(i + 1)} [[rashi|rashi]] of the sidereal zodiac, from ${i * 30}° to ${(i + 1) * 30}°. It is a ${s.modality === "movable" ? "[[chara-rashi|movable (chara)]]" : s.modality === "fixed" ? "[[sthira-rashi|fixed (sthira)]]" : "[[dvisvabhava-rashi|dual (dvisvabhava)]]"} ${s.element} sign, ${s.odd ? "odd (masculine, cruel by classical label)" : "even (feminine, gentle by classical label)"}, ruled by ${planetLink(s.lord)}. ${t.meaning}`,
    etymology: `${IAST_SIGNS[i]} means ${t.nameMeaning}.`,
    application: `When ${s.sanskrit} rises, it is the [[lagna]] and ${s.lord} is the lagna lord. A graha placed in ${s.sanskrit} takes on its colour, modified by its own dignity here and by ${s.lord}'s condition (the dispositor).`,
    examples: [`If the Moon is in ${s.sanskrit}, the person's [[rashi]] (Moon sign) is ${s.sanskrit}, and [[sade-sati]] runs while Saturn transits ${SIGNS[(i + 11) % 12].sanskrit}, ${s.sanskrit} and ${SIGNS[(i + 1) % 12].sanskrit}.`],
    related: ["rashi", "zodiac", "lagna", PLANET_SLUG[s.lord], SIGN_SLUG((i + 11) % 12), SIGN_SLUG((i + 1) % 12)],
    references: [bphs("Ch. 4, the signs (Rashisvarupa)", "Nature, element, direction and rising of each sign."), mw("Meaning of the sign's name."), { source: "brihat-jataka", kind: "classical", note: "Describes the signs and their qualities in its opening chapter.", checked: false }],
    facts: [
      ["Span", `${i * 30}°–${(i + 1) * 30}° sidereal`],
      ["Lord", s.lord],
      ["Element", s.element[0].toUpperCase() + s.element.slice(1)],
      ["Modality", s.modality === "movable" ? "Movable (chara)" : s.modality === "fixed" ? "Fixed (sthira)" : "Dual (dvisvabhava)"],
      ["Odd / even", s.odd ? "Odd" : "Even"],
      ["Direction", DIRECTIONS[i % 4]],
      ["Rising", RISING[t.rising]],
      ["Symbol", t.symbol],
      ["Exalted here", exalted.length ? exalted.map((p) => `${p} (${deg(EXALTATION[p].degree)})`).join(", ") : "—"],
      ["Debilitated here", debilitated.length ? debilitated.join(", ") : "—"],
      ["Moolatrikona here", mtHere.length ? mtHere.map((p) => `${p} ${deg(MOOLATRIKONA[p]!.from)}–${deg(MOOLATRIKONA[p]!.to)}`).join(", ") : "—"],
      ["Nakshatras", naks.join(", ")],
    ],
    tool: "/charts/d1",
  }
}

// ---------------------------------------------------------------- bhavas

const HOUSES: { names: string; dev: string; covers: string; karaka: string; groups: string[] }[] = [
  { names: "Tanu, Lagna", dev: "तनु", covers: "the self, body, health, personality and general fortune", karaka: "Sun", groups: ["kendra", "trikona"] },
  { names: "Dhana", dev: "धन", covers: "wealth, family, speech, food and the face", karaka: "Jupiter", groups: ["panaphara", "maraka"] },
  { names: "Sahaja, Bhratri", dev: "सहज", covers: "younger siblings, courage, effort, short journeys and the hands", karaka: "Mars", groups: ["upachaya", "apoklima"] },
  { names: "Sukha, Bandhu, Matri", dev: "सुख", covers: "mother, home, land, vehicles, comfort and schooling", karaka: "Moon (Mercury is also given by some lists)", groups: ["kendra"] },
  { names: "Putra, Buddhi", dev: "पुत्र", covers: "children, intelligence, past merit (purva punya), mantra and creativity", karaka: "Jupiter", groups: ["trikona", "panaphara"] },
  { names: "Ari, Ripu, Shatru", dev: "अरि", covers: "enemies, illness, debts, litigation and service", karaka: "Mars (Saturn is also given)", groups: ["dusthana", "upachaya", "apoklima"] },
  { names: "Yuvati, Kalatra, Jaya", dev: "कलत्र", covers: "spouse, marriage, partnerships, trade and travel", karaka: "Venus", groups: ["kendra", "maraka"] },
  { names: "Randhra, Ayu, Mrityu", dev: "रन्ध्र", covers: "longevity, sudden events, hidden matters, inheritance and transformation", karaka: "Saturn", groups: ["dusthana", "panaphara"] },
  { names: "Dharma, Bhagya, Pitri", dev: "धर्म", covers: "fortune, dharma, the father (in Parashari practice), teachers and long journeys", karaka: "Jupiter (the Sun for the father)", groups: ["trikona", "apoklima"] },
  { names: "Karma, Rajya", dev: "कर्म", covers: "career, action, status and authority", karaka: "Sun, Mercury, Jupiter and Saturn (lists vary)", groups: ["kendra", "upachaya"] },
  { names: "Labha, Aya", dev: "लाभ", covers: "gains, income, elder siblings, friends and fulfilment of desires", karaka: "Jupiter", groups: ["upachaya", "panaphara"] },
  { names: "Vyaya, Moksha", dev: "व्यय", covers: "losses, expenses, foreign lands, sleep, the bed and liberation", karaka: "Saturn", groups: ["dusthana", "apoklima"] },
]
const GROUP_LINK: Record<string, string> = {
  kendra: "[[kendra]]", trikona: "[[trikona]]", dusthana: "[[dusthana]]", upachaya: "[[upachaya]]", panaphara: "[[panaphara]]", apoklima: "[[apoklima]]", maraka: "[[maraka|maraka]]",
}

const WORD_ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"]

function bhavaEntry(i: number): EntryInput {
  const h = HOUSES[i]
  const n = i + 1
  return {
    slug: `house-${n}`,
    term: `${WORD_ORDINAL[i]} house`,
    devanagari: h.dev,
    english: `${ordinal(n)} house (${h.names.split(",")[0]} Bhava)`,
    category: "bhavas",
    level: "beginner",
    aliases: [`${ordinal(n)} house`, ...h.names.split(", ").map((x) => `${x} Bhava`), `${ordinal(n)} bhava`, `house ${n}`, `H${n}`],
    tags: ["house", ...h.groups],
    short: `The ${ordinal(n)} house (${h.names.split(",")[0]}): ${h.covers}.`,
    meaning: `The ${ordinal(n)} [[bhava]], called ${h.names}. It covers ${h.covers}. It is a ${list(h.groups.map((g) => GROUP_LINK[g]))} house.`,
    application: `Judge the ${ordinal(n)} house from its lord (where it sits, its strength), the grahas in it, the aspects on it and its [[bhava-karaka|karaka]]. Count it also from the Moon ([[chandra-lagna]]) and, for its subtler matters, look at the relevant [[varga]].${n > 1 ? ` By [[bhavat-bhavam|Bhavat bhavam]], look also at the ${ordinal(((2 * n - 2) % 12) + 1)} house, which is the ${ordinal(n)} from the ${ordinal(n)}.` : ""}`,
    examples: [`In an Aries-rising chart with whole-sign houses, the ${ordinal(n)} house is ${SIGNS[i].sanskrit} (${SIGNS[i].name}) and its lord is ${SIGNS[i].lord}.`],
    related: ["bhava", "lagna", ...h.groups, "bhava-karaka", ...(n > 1 ? [`house-${n - 1}`] : []), ...(n < 12 ? [`house-${n + 1}`] : [])],
    references: [
      bphs("Ch. 11, judging the houses (Bhava Vivechana)", "Lists what each house signifies."),
      bphs("Chapters on the effects of each house (following ch. 11)"),
      { source: "phaladeepika", kind: "classical", note: "Gives house significations and the groupings kendra, panaphara, apoklima and upachaya.", checked: false },
    ],
    tool: "/charts/houses",
    facts: [["Names", h.names], ["Signifies", h.covers], ["Karaka", h.karaka], ["Groups", h.groups.join(", ")], ["Natural sign", `${SIGNS[i].sanskrit} (as house ${n} of the natural zodiac)`]],
  }
}

// ---------------------------------------------------------------- nakshatras

/** Meanings of the names where the dictionary gloss is plain. Left out where it is disputed. */
const NAK_NAME: Record<string, string> = {
  Ashwini: "connected with horses; the name of the Ashwin twins' asterism",
  Bharani: "she who bears",
  Krittika: "the Pleiades; often explained as 'the cutters'",
  Rohini: "the red one",
  Mrigashira: "deer's head",
  Ardra: "moist, fresh",
  Punarvasu: "good again, renewed",
  Pushya: "nourishment, flourishing",
  Ashlesha: "the embracer, entwining",
  Magha: "bounty, the mighty",
  Hasta: "hand",
  Chitra: "bright, variegated",
  Vishakha: "branched, forked",
  Anuradha: "following Radha (the former name of Vishakha)",
  Jyeshtha: "the eldest",
  Mula: "root",
  "Purva Ashadha": "the former unconquered",
  "Uttara Ashadha": "the latter unconquered",
  Shravana: "hearing",
  Dhanishta: "most wealthy",
  Shatabhisha: "having a hundred physicians",
  Revati: "wealthy, prosperous",
}
const NAK_DEV = ["अश्विनी", "भरणी", "कृत्तिका", "रोहिणी", "मृगशिरा", "आर्द्रा", "पुनर्वसु", "पुष्य", "आश्लेषा", "मघा", "पूर्वा फाल्गुनी", "उत्तरा फाल्गुनी", "हस्त", "चित्रा", "स्वाती", "विशाखा", "अनुराधा", "ज्येष्ठा", "मूल", "पूर्वाषाढा", "उत्तराषाढा", "श्रवण", "धनिष्ठा", "शतभिषा", "पूर्वा भाद्रपदा", "उत्तरा भाद्रपदा", "रेवती"]
const NAK_ALIASES: Record<string, string[]> = {
  Ashwini: ["Aswini", "Asvini"], Krittika: ["Kritika", "Kartika"], Mrigashira: ["Mrigasira", "Mrigashirsha"], Ardra: ["Arudra", "Thiruvathirai"], Pushya: ["Pushyami", "Pooyam", "Tishya"],
  Ashlesha: ["Aslesha", "Ayilyam"], "Purva Phalguni": ["Purva Phalguni", "Pubba", "Pooram"], "Uttara Phalguni": ["Uttaraphalguni", "Uttara", "Uthiram"], Swati: ["Svati", "Chothi"],
  Vishakha: ["Visakha", "Vishaka"], Jyeshtha: ["Jyestha", "Kettai"], Mula: ["Moola", "Moolam"], "Purva Ashadha": ["Purvashadha", "Pooradam"], "Uttara Ashadha": ["Uttarashadha", "Uthradam"],
  Shravana: ["Sravana", "Thiruvonam"], Dhanishta: ["Dhanishtha", "Shravishtha", "Avittam"], Shatabhisha: ["Satabhisha", "Shatataraka", "Sadhayam"], "Purva Bhadrapada": ["Purvabhadra", "Poorattathi"],
  "Uttara Bhadrapada": ["Uttarabhadra", "Uthrattathi"], Revati: ["Revathi"],
}
const nakSlug = nakshatraSlug
const dms = (x: number) => {
  const d = Math.floor(x + 1e-9)
  const m = Math.round((x - d) * 60)
  return m === 60 ? `${d + 1}°00′` : `${d}°${String(m).padStart(2, "0")}′`
}
/** An arc as degrees, minutes and (when there are any) seconds. */
const arc = (x: number) => {
  const total = Math.round(x * 3600)
  const d = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  return `${d}°${String(m).padStart(2, "0")}′${sec ? `${String(sec).padStart(2, "0")}″` : ""}`
}
const NADI_NAMES = ["Adi (Vata)", "Madhya (Pitta)", "Antya (Kapha)"]

function nakshatraEntry(i: number): EntryInput {
  const n = NAKSHATRAS[i]
  const span = 360 / 27
  const start = i * span
  const end = start + span
  const signs = [Math.floor(start / 30), Math.floor((end - 1e-9) / 30)]
  const inSigns = signs[0] === signs[1] ? `${SIGNS[signs[0]].sanskrit}` : `${SIGNS[signs[0]].sanskrit} and ${SIGNS[signs[1]].sanskrit}`
  const local = (x: number) => `${SIGNS[Math.floor(x / 30) % 12].sanskrit} ${dms(x % 30)}`
  const padas = [0, 1, 2, 3].map((p) => {
    const ps = start + (p * span) / 4
    // Navamsha of the pada: the zodiac's 108 padas run through the signs from Aries.
    return `Pada ${p + 1}: ${local(ps)}, navamsha ${SIGNS[(i * 4 + p) % 12].sanskrit}`
  })
  const meaningName = NAK_NAME[n.name]
  const gandanta = [8, 17, 26].includes(i) || [0, 9, 18].includes(i)
  return {
    slug: nakSlug(n.name),
    term: n.name,
    devanagari: NAK_DEV[i],
    category: "nakshatras",
    level: "beginner",
    aliases: [...(NAK_ALIASES[n.name] ?? []), `nakshatra ${i + 1}`],
    tags: ["nakshatra", n.gana.toLowerCase(), `${n.lord.toLowerCase()} nakshatra`],
    short: `${n.name}, the ${ordinal(i + 1)} nakshatra (${local(start)} to ${local(end % 360 || 360)}), ruled by ${n.lord}. Deity: ${n.deity}.`,
    meaning: `${n.name} is the ${ordinal(i + 1)} of the 27 [[nakshatra|nakshatras]], spanning ${dms(start)} to ${dms(end)} of the sidereal zodiac, in ${inSigns}. Its [[vimshottari-dasha|Vimshottari]] lord is ${planetLink(n.lord)} and its presiding deity ${n.deity}. It belongs to the ${n.gana} [[gana]].${gandanta ? " Its junction with the neighbouring water/fire sign is a [[gandanta]] zone." : ""}`,
    etymology: meaningName ? `The name is usually explained as ${meaningName}.` : undefined,
    derivation: `Each nakshatra is 360°/27 = 13°20′. ${n.name} begins at ${dms(start)}. It has four [[pada|padas]] of 3°20′ each:\n\n${padas.join("\n\n")}`,
    application: `A Moon in ${n.name} makes it the birth star (janma nakshatra): the [[vimshottari-dasha]] begins with the ${n.lord} period, for the fraction of ${n.name} the Moon has still to cross. In [[ashtakoota]] matching it supplies gana (${n.gana}), yoni (${n.yoni}) and [[nadi-koota|nadi]] (${NADI_NAMES[n.nadi]}). In [[muhurta]] each nakshatra is graded for activities; [[tarabala]] counts from the birth star.`,
    examples: [`Moon at ${local(start + span / 2)}: halfway through ${n.name}, so about half of ${n.lord}'s ${VIMSHOTTARI_YEARS[n.lord]}-year period remains at birth.`],
    related: ["nakshatra", "pada", PLANET_SLUG[n.lord], ...new Set(signs.map(SIGN_SLUG)), nakSlug(NAKSHATRAS[(i + 26) % 27].name), nakSlug(NAKSHATRAS[(i + 1) % 27].name), "vimshottari-dasha"],
    references: [
      { source: "muhurta-chintamani", kind: "classical", note: "Classifies the nakshatras for activities (fixed, movable, sharp, gentle and so on).", checked: false },
      { source: "bphs", kind: "classical", chapter: "Ch. 46, dashas", note: "Vimshottari lords by nakshatra.", checked: false },
      ...(meaningName ? [mw("Meaning of the name.")] : []),
    ],
    traditions: n.name === "Uttara Ashadha" || n.name === "Shravana" ? "[[abhijit]], a 28th nakshatra, is carved out of the end of Uttara Ashadha and the start of Shravana in Muhurta and some dasha systems." : undefined,
    tool: "/charts/planets",
    facts: [
      ["Span", `${dms(start)} – ${dms(end)} (${local(start)} – ${local(end % 360 || 360)})`],
      ["Lord", n.lord],
      ["Deity", n.deity],
      ["Gana", n.gana],
      ["Yoni", n.yoni],
      ["Nadi", NADI_NAMES[n.nadi]],
      ["Padas", padas.map((p) => p.split(":")[0] + ":" + p.split(",")[1]).join("; ")],
    ],
  }
}

// ---------------------------------------------------------------- vargas

const VARGAS: { n: number; name: string; dev?: string; area: string; rule: string; aliases?: string[]; level?: "intermediate" | "advanced" }[] = [
  { n: 1, name: "Rashi", area: "the body and everything in general: the birth chart itself", rule: "The sign itself, undivided.", aliases: ["Rasi chart", "Lagna chart", "birth chart"] },
  { n: 2, name: "Hora", dev: "होरा", area: "wealth", rule: "Each sign in two halves of 15°. In odd signs the first half is the Sun's hora (Leo) and the second the Moon's (Cancer); in even signs the reverse. Other hora schemes exist." },
  { n: 3, name: "Drekkana", dev: "द्रेक्काण", area: "siblings, courage", rule: "Three parts of 10°: the sign itself, then the 5th and 9th signs from it.", aliases: ["Drekkana", "Decanate", "Dreshkana"] },
  { n: 4, name: "Chaturthamsha", area: "fortune, property, residence", rule: "Four parts of 7°30′: the sign, then the 4th, 7th and 10th from it.", aliases: ["Turyamsha", "Chaturthamsa"] },
  { n: 7, name: "Saptamsha", dev: "सप्तांश", area: "children and grandchildren", rule: "Seven parts of 4°17′: odd signs count from the sign itself, even signs from the 7th.", aliases: ["Saptamsa"] },
  { n: 9, name: "Navamsha", dev: "नवांश", area: "spouse, dharma, and the strength of every graha", rule: "Nine parts of 3°20′ (one nakshatra pada each). Movable signs count from the sign itself, fixed signs from the 9th, dual signs from the 5th; the result is the same as counting padas from Aries.", aliases: ["Navamsa", "Navansh", "D-9"] },
  { n: 10, name: "Dashamsha", dev: "दशांश", area: "career and actions in the world", rule: "Ten parts of 3°: odd signs count from the sign itself, even signs from the 9th.", aliases: ["Dasamsa", "Dashansh"] },
  { n: 12, name: "Dvadashamsha", dev: "द्वादशांश", area: "parents", rule: "Twelve parts of 2°30′, counted from the sign itself.", aliases: ["Dwadashamsa", "Dvadasamsa"] },
  { n: 16, name: "Shodashamsha", area: "vehicles, comforts and happiness", rule: "Sixteen parts of 1°52′30″: movable signs from Aries, fixed from Leo, dual from Sagittarius.", aliases: ["Kalamsha", "Shodasamsa"], level: "advanced" },
  { n: 20, name: "Vimshamsha", area: "spiritual practice and worship", rule: "Twenty parts of 1°30′: movable signs from Aries, fixed from Sagittarius, dual from Leo.", aliases: ["Vimsamsa"], level: "advanced" },
  { n: 24, name: "Chaturvimshamsha", area: "learning and education", rule: "Twenty-four parts of 1°15′: odd signs from Leo, even signs from Cancer.", aliases: ["Siddhamsha", "Chaturvimsamsa"], level: "advanced" },
  { n: 27, name: "Saptavimshamsha", area: "strengths and weaknesses", rule: "Twenty-seven parts of 1°06′40″: fire signs from Aries, earth from Cancer, air from Libra, water from Capricorn.", aliases: ["Bhamsha", "Nakshatramsha"], level: "advanced" },
  { n: 30, name: "Trimshamsha", area: "misfortune and difficulties", rule: "Five unequal parts ruled by Mars, Saturn, Jupiter, Mercury and Venus: in odd signs 5°, 5°, 8°, 7°, 5° in that order; in even signs the order is reversed.", aliases: ["Trimsamsa"], level: "advanced" },
  { n: 40, name: "Khavedamsha", area: "auspicious and inauspicious effects (maternal line, in later practice)", rule: "Forty parts of 0°45′: odd signs from Aries, even signs from Libra.", aliases: ["Chatvarimshamsha"], level: "advanced" },
  { n: 45, name: "Akshavedamsha", area: "all matters (paternal line and character, in later practice)", rule: "Forty-five parts of 0°40′: movable signs from Aries, fixed from Leo, dual from Sagittarius.", level: "advanced" },
  { n: 60, name: "Shashtyamsha", area: "all matters; given great weight by Parashara", rule: "Sixty parts of 0°30′, counted from the sign itself. Each has a name and a benefic or malefic nature.", aliases: ["Shashtiamsa", "Shastiamsha"], level: "advanced" },
]

function vargaEntry(v: (typeof VARGAS)[number]): EntryInput {
  const slug = v.n === 1 ? "rashi-chart" : v.name.toLowerCase()
  return {
    slug,
    term: v.n === 1 ? "Rashi chart (D1)" : v.name,
    devanagari: v.dev,
    english: v.n === 1 ? "birth chart" : v.n === 2 ? "half of a sign" : `${ordinal(v.n)} division`,
    category: "vargas",
    level: v.level ?? (v.n <= 12 ? "intermediate" : "advanced"),
    aliases: [`D${v.n}`, `D-${v.n}`, ...(v.aliases ?? [])],
    tags: ["varga", "divisional chart", ...(v.n === 9 ? ["shadvarga", "saptavarga", "dashavarga", "shodashavarga"] : [])],
    short: `D${v.n}${v.n === 1 ? "" : `, ${v.name}`}: the divisional chart for ${v.area}.`,
    meaning: v.n === 1
      ? "The Rashi chart (D1) places each graha in the sign it occupies, with the [[lagna]] as the first house. Every other [[varga]] is read against it."
      : `${v.name} (D${v.n}) is the [[varga|divisional chart]] made by dividing every sign into ${v.n} parts. Parashara assigns it to ${v.area}.${v.n === 9 ? " After the Rashi chart it is the most used chart in Jyotisha: a graha's dignity in the navamsha is taken as a test of its real strength, and [[vargottama]] (same sign in D1 and D9) strengthens it." : ""}`,
    derivation: `${v.rule} The sign a graha's longitude falls in becomes its place in the D${v.n}.`,
    application: v.n === 1
      ? "Everything starts here: houses, lords, yogas, aspects. Confirm its promises in the relevant varga."
      : `Read the D${v.n} for ${v.area}: its lagna, the lord of the relevant house there, and how the D1's key grahas are placed. Its lagna changes every few minutes${v.n >= 16 ? " (for D" + v.n + " in well under ten minutes)" : ""}, so it needs an accurate birth time.`,
    related: ["varga", "rashi-chart", "navamsha", "shodashavarga", ...(v.n === 9 ? ["vargottama", "pada"] : [])].filter((x) => x !== slug),
    references: [bphs("Ch. 6, the sixteen divisions (Shodashavarga)", "Gives the method of each division."), bphs("Ch. 7, considering the divisions", "Assigns a matter to each division.")],
    traditions: v.n === 2 ? "Parashari hora is the usual scheme; others (such as cyclic horas) exist." : v.n >= 40 ? "Later authors add maternal and paternal meanings to D40 and D45; Parashara's text gives broader meanings." : undefined,
    tool: [27, 40].includes(v.n) ? undefined : `/charts/d${v.n}`,
    facts: [["Parts per sign", String(v.n)], ["Each part", v.n === 30 ? "unequal: 5°, 5°, 8°, 7°, 5°" : arc(30 / v.n)], ["Used for", v.area]],
  }
}

const VARGA_SLUGS = VARGAS.map((v) => (v.n === 1 ? "rashi-chart" : v.name.toLowerCase()))

const VARGA_CONCEPTS: EntryInput[] = [
  {
    slug: "varga",
    term: "Varga",
    devanagari: "वर्ग",
    iast: "varga",
    english: "division; divisional chart",
    category: "vargas",
    level: "intermediate",
    aliases: ["divisional chart", "divisional charts", "vargas", "Amsha chart", "D-charts", "harmonic chart"],
    tags: ["varga", "divisional chart"],
    short: "A varga is a divisional chart: each sign is split into equal parts, and each part is mapped to a sign. D9 and D10 are vargas.",
    meaning: "A varga (also [[amsha]] chart) is built by dividing every sign into N parts and assigning each part to a sign by a fixed rule; a graha's longitude then falls in some sign of the D-N chart. Parashara lists sixteen ([[shodashavarga]]), each assigned to an area of life, from the [[rashi-chart]] (D1) to the [[shashtyamsha]] (D60). The [[navamsha]] (D9) is the most used.",
    etymology: "varga, a group, a division, a class.",
    application: "Confirm in the relevant varga what the Rashi chart promises: career in the [[dashamsha]], children in the [[saptamsha]], marriage in the navamsha. A graha strong in many vargas is strong overall; see also [[vargottama]]. The finer the division, the more the birth time matters.",
    related: [...VARGA_SLUGS, "shodashavarga", "vargottama", "amsha"],
    references: [bphs("Ch. 6, the sixteen divisions (Shodashavarga)"), bphs("Ch. 7, considering the divisions"), mw("Meaning of the word.")],
    tool: "/charts/d9",
  },
  {
    slug: "shodashavarga",
    term: "Shodashavarga",
    devanagari: "षोडशवर्ग",
    iast: "ṣoḍaśavarga",
    english: "the sixteen divisions",
    category: "vargas",
    level: "advanced",
    aliases: ["sixteen vargas", "Shadvarga", "Saptavarga", "Dashavarga", "Vimshopaka bala", "Vimsopaka"],
    tags: ["varga"],
    short: "The sixteen divisional charts of Parashara, D1 to D60, and the smaller sets (six, seven, ten) used to weigh a graha's dignity.",
    meaning: "Parashara's sixteen vargas are D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D45 and D60. Smaller groups are used to weigh dignity: shadvarga (six: D1, D2, D3, D9, D12, D30), saptavarga (adds D7) and dashavarga (adds D10, D16, D60). Vimshopaka bala scores a graha's dignity across a group out of 20.",
    etymology: "ṣoḍaśa, sixteen + varga.",
    traditions: "Saptavarga strength in [[shadbala]] uses seven of these charts. Weights for vimshopaka bala differ by group.",
    related: ["varga", "shadbala", "dignity", "navamsha"],
    references: [bphs("Ch. 6, the sixteen divisions (Shodashavarga)"), bphs("Ch. 7, considering the divisions", "Vimshopaka strength and the groups of vargas.")],
    tool: "/calculations/saptavarga",
  },
]

/** English says "the Sun" and "the Moon" but plain "Mars"; the templates above don't know which they got. */
const article = (t: string) => t.replace(/(?<=ruled by |lord is |Judge |wherever |, |and |of |by |with |its lord )(\[\[[a-z-]+\|)?(Sun|Moon)\b(?= |'s|\]\]|\.|,)(?! sign| in | at )/g, "the $&")
const polish = (e: EntryInput): EntryInput => ({ ...e, short: article(e.short), meaning: article(e.meaning), application: e.application && article(e.application), examples: e.examples?.map(article) })

export const FAMILY_ENTRIES: EntryInput[] = [
  ...VARGA_CONCEPTS,
  ...PLANET_IDS.map(grahaEntry),
  ...SIGNS.map((s) => rashiEntry(s.index)),
  ...HOUSES.map((_, i) => bhavaEntry(i)),
  ...NAKSHATRAS.map((n) => nakshatraEntry(n.index)),
  ...VARGAS.map(vargaEntry),
].map(polish)
