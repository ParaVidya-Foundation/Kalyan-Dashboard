/**
 * Chart assistant: answers questions about the user's computed chart and explains terms.
 * Deterministic keyword matching over the stored BirthChart; no AI, no network, no invented
 * values: every fact in an answer is read from the chart. Client-safe (no ephemeris).
 */
import { PLANET_IDS, SIGNS, type PlanetId } from "./constants"
import { activePeriods } from "./dasha"
import type { BirthChart, PlanetPosition } from "./types"
import { leadingYogas } from "./yoga-library"
import { yogasOf } from "./yogas-raman"

export interface AssistantLink {
  label: string
  href: string
}

export interface AssistantAnswer {
  /** Paragraphs or bullet lines ("• …"). */
  lines: string[]
  links?: AssistantLink[]
}

export const SUGGESTED_QUESTIONS = [
  "What is my lagna?",
  "Which dasha am I running?",
  "Where is Saturn?",
  "Tell me about my 7th house",
  "Which yogas are present?",
  "Am I manglik?",
  "What are special lagnas?",
] as const

const ORD = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`
const deg = (d: number) => `${Math.floor(d)}°${String(Math.floor((d % 1) * 60)).padStart(2, "0")}′`

function fmtDate(iso: string, tz: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

/** Terms explained without a chart. Plain explanations written for this app. */
const GLOSSARY: { keys: RegExp; title: string; lines: string[]; links?: AssistantLink[] }[] = [
  {
    keys: /special lagna|hora lagna|ghati lagna|bhava lagna|sree lagna|shree lagna|indu lagna/,
    title: "Special lagnas",
    lines: [
      "Special lagnas are extra rising points used alongside the ordinary Lagna, each moving at its own rate from sunrise: Bhava Lagna (one sign per 2 hours), Hora Lagna (one sign per hour, used for wealth), Ghati Lagna (one sign per 24 minutes, used for power and status). Others include Sree Lagna and Indu Lagna.",
      "Kalyan does not calculate special lagnas yet; your chart shows the ordinary Lagna and the Arudha padas (House Report).",
    ],
    links: [{ label: "House Report", href: "/charts/houses" }],
  },
  {
    keys: /\b(lagna|ascendant|rising sign)\b/,
    title: "Lagna (ascendant)",
    lines: ["The Lagna is the zodiac sign rising on the eastern horizon at the moment of birth. It is the 1st house, and every other house is counted from it."],
    links: [{ label: "D1 Lagna Chart", href: "/charts/d1" }],
  },
  {
    keys: /\b(nakshatra|birth star|lunar mansion)/,
    title: "Nakshatra",
    lines: ["The zodiac is divided into 27 nakshatras of 13°20′ each, every one with four padas (quarters). The Moon's nakshatra at birth sets the starting point of the Vimshottari dasha."],
  },
  {
    keys: /\b(antardasha|bhukti|sub ?period)/,
    title: "Antardasha",
    lines: ["An antardasha is a sub-period inside a mahadasha. Each mahadasha is split into nine antardashas in the same planetary order, in proportion to each planet's years."],
    links: [{ label: "Vimshottari Dasha", href: "/dasha/vimshottari" }],
  },
  {
    keys: /\b(dasha|mahadasha|vimshottari)/,
    title: "Dasha",
    lines: [
      "A dasha is a planetary period. The Vimshottari system spans 120 years: Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17. It begins with the lord of the Moon's nakshatra at birth.",
    ],
    links: [{ label: "All Dasha Overview", href: "/dasha" }],
  },
  {
    keys: /\b(navamsa|navamsha|d9)\b/,
    title: "Navamsa (D9)",
    lines: ["The navamsa divides each sign into nine parts of 3°20′. It is the most used divisional chart, read for marriage and for the inner strength of planets."],
    links: [{ label: "D9 Navamsa", href: "/charts/d9" }],
  },
  {
    keys: /\b(divisional|varga)/,
    title: "Divisional charts",
    lines: ["Divisional charts (vargas) split each sign into equal parts and map them onto a new chart, each read for one area of life: D2 wealth, D7 children, D9 marriage, D10 career, and so on."],
    links: [{ label: "Saptavarga", href: "/calculations/saptavarga" }],
  },
  {
    keys: /\bashtakavarga\b/,
    title: "Ashtakavarga",
    lines: ["Ashtakavarga gives each sign a score (bindus) from the eight reference points. Signs with more bindus give better results when planets transit them; the total across all signs is always 337."],
    links: [{ label: "Ashtakavarga", href: "/calculations/ashtakavarga" }],
  },
  {
    keys: /\b(shadbala|planet strength|strongest)/,
    title: "Shadbala",
    lines: ["Shadbala measures a planet's strength from six sources (position, direction, time, motion, natural strength and aspects), in rupas. Each planet has a minimum it should reach."],
    links: [{ label: "Shadbala", href: "/calculations/shadbala" }],
  },
  {
    keys: /\b(manglik|mangal dosha|kuja dosha)/,
    title: "Manglik (Kuja dosha)",
    lines: ["A chart is called manglik when Mars is in the 1st, 2nd, 4th, 7th, 8th or 12th house, counted from the Lagna, the Moon or Venus. It is mainly checked in matchmaking."],
    links: [{ label: "Yogas & Doshas", href: "/charts/yogas" }],
  },
  {
    keys: /\b(yoga|yogas)\b/,
    title: "Yogas",
    lines: ["A yoga is a defined combination of planets, houses or signs, such as Gajakesari (Jupiter in a kendra from the Moon). Kalyan lists each yoga with its rule, its source and the evidence in your chart."],
    links: [{ label: "Yogas & Doshas", href: "/charts/yogas" }],
  },
  {
    keys: /\b(sade ?sati)/,
    title: "Sade Sati",
    lines: ["Sade Sati is the roughly 7½-year span when Saturn transits the 12th, 1st and 2nd signs from the natal Moon."],
    links: [{ label: "Transits", href: "/calculations/transits" }],
  },
  {
    keys: /\b(panchang|tithi|karana)\b/,
    title: "Panchang",
    lines: ["The Panchang has five limbs: weekday (vara), lunar day (tithi), nakshatra, yoga and karana. Your birth Panchang appears with the D1 chart."],
    links: [{ label: "D1 Lagna Chart", href: "/charts/d1" }],
  },
  {
    keys: /\b(arudha|pada)\b/,
    title: "Arudha padas",
    lines: ["An Arudha pada is the image of a house: count from the house to its lord, then the same distance again from the lord. The Arudha Lagna (A1) shows how a person is seen by others."],
    links: [{ label: "House Report", href: "/charts/houses" }],
  },
  {
    keys: /\b(retrograde|vakri)/,
    title: "Retrograde",
    lines: ["A planet is retrograde when, seen from Earth, it appears to move backwards through the zodiac. Rahu and Ketu are always retrograde by mean motion."],
  },
  {
    keys: /\b(combust|asta)\b/,
    title: "Combustion",
    lines: ["A planet is combust when it is too close to the Sun to be seen; each planet has its own distance. Combust planets are considered weakened."],
  },
]

const PLANET_WORDS: Record<PlanetId, RegExp> = {
  Sun: /\b(sun|surya)\b/,
  Moon: /\b(moon|chandra)\b/,
  Mars: /\b(mars|mangal|kuja)\b/,
  Mercury: /\b(mercury|budha|budh)\b/,
  Jupiter: /\b(jupiter|guru|brihaspati)\b/,
  Venus: /\b(venus|shukra)\b/,
  Saturn: /\b(saturn|shani)\b/,
  Rahu: /\brahu\b/,
  Ketu: /\bketu\b/,
}

const DIGNITY_TEXT: Record<string, string> = {
  exalted: "exalted",
  debilitated: "debilitated",
  moolatrikona: "in its moolatrikona sign",
  own: "in its own sign",
  friend: "in a friendly sign",
  neutral: "in a neutral sign",
  enemy: "in an enemy sign",
}

function planetLine(p: PlanetPosition): string {
  const flags = [p.retrograde && p.id !== "Rahu" && p.id !== "Ketu" ? "retrograde" : "", p.combust ? "combust" : ""].filter(Boolean)
  return `${p.id} is in ${p.signName} at ${deg(p.degree)}, in the ${ORD(p.house)} house, ${p.nakshatra} nakshatra pada ${p.pada}; ${DIGNITY_TEXT[p.dignity] ?? p.dignity}${flags.length ? `, ${flags.join(" and ")}` : ""}.`
}

function houseAnswer(chart: BirthChart, n: number): AssistantAnswer {
  const h = chart.houses.find((x) => x.house === n)
  if (!h) return { lines: [`There is no ${ORD(n)} house; houses run from 1 to 12.`] }
  const occupants = h.planets.length ? `Planets in it: ${h.planets.join(", ")}.` : "No planets occupy it."
  return {
    lines: [
      `Your ${ORD(n)} house is ${h.signName}. Its lord ${h.lord} sits in your ${ORD(h.lordHouse)} house.`,
      occupants,
      `Houses are whole signs counted from your Lagna (${chart.ascendant.signName}).`,
    ],
    links: [{ label: "House Report", href: "/charts/houses" }],
  }
}

function dashaAnswer(chart: BirthChart, now: Date): AssistantAnswer {
  const tz = chart.input.place.timezone
  const chain = activePeriods(chart.dashas.vimshottari.periods, now)
  if (!chain.length) return { lines: ["The current date is outside the stored Vimshottari periods of this chart."], links: [{ label: "Vimshottari Dasha", href: "/dasha/vimshottari" }] }
  const [md, ad] = chain
  const lines = [`You are in ${md.lord} mahadasha (${fmtDate(md.start, tz)} – ${fmtDate(md.end, tz)}).`]
  if (ad) lines.push(`The current antardasha is ${ad.lord}, until ${fmtDate(ad.end, tz)}.`)
  const idx = chart.dashas.vimshottari.periods.indexOf(md)
  const next = chart.dashas.vimshottari.periods[idx + 1]
  if (next) lines.push(`Next mahadasha: ${next.lord}, from ${fmtDate(next.start, tz)}.`)
  return { lines, links: [{ label: "Vimshottari Dasha", href: "/dasha/vimshottari" }, { label: "Life Prediction", href: "/advanced/life-prediction" }] }
}

/** Answer one question. `chart` may be null (only term explanations then). */
export function answerQuestion(question: string, chart: BirthChart | null, now: Date = new Date()): AssistantAnswer {
  const q = ` ${question.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ")} `
  const asksDefinition = /\b(what (is|are|does)|whats|define|meaning|mean|explain)\b/.test(q) && !/\bmy\b|\bam i\b|\bi am\b/.test(q)
  const glossary = GLOSSARY.find((g) => g.keys.test(q))

  if (/^ (hi|hello|hey|namaste|help) $/.test(q) || /\bwhat can you\b/.test(q)) {
    return {
      lines: [
        "I answer from your computed chart: Lagna, Moon and Sun signs, nakshatra, planet positions, houses and their lords, the running dasha, yogas, manglik status, Panchang and planet strength. I can also explain terms such as navamsa or ashtakavarga.",
      ],
    }
  }
  if (glossary && (asksDefinition || glossary.title === "Special lagnas")) return { lines: glossary.lines, links: glossary.links }

  if (!chart) {
    if (glossary) return { lines: glossary.lines, links: glossary.links }
    return { lines: ["Generate your Kundli first, and I can answer questions about your own chart."], links: [{ label: "Generate Kundli", href: "/" }] }
  }
  const by = Object.fromEntries(chart.planets.map((p) => [p.id, p])) as Record<PlanetId, PlanetPosition>

  // Sign questions come before planet questions ("moon sign" is not "the Moon").
  if (/\b(lagna|ascendant|rising)\b/.test(q)) {
    const a = chart.ascendant
    const lord = SIGNS[a.sign].lord
    return {
      lines: [
        `Your Lagna is ${a.signName} at ${deg(a.degree)}, in ${a.nakshatra} nakshatra pada ${a.pada}.`,
        `Its lord ${lord} is in ${by[lord].signName}, your ${ORD(by[lord].house)} house.`,
      ],
      links: [{ label: "D1 Lagna Chart", href: "/charts/d1" }],
    }
  }
  if (/\b(moon sign|rashi|rasi|janma rashi)\b/.test(q)) {
    const m = by.Moon
    return { lines: [`Your Moon sign (rashi) is ${m.signName}; the Moon is in ${m.nakshatra} nakshatra pada ${m.pada}, in your ${ORD(m.house)} house.`] }
  }
  if (/\b(sun sign)\b/.test(q)) {
    return { lines: [`Your sidereal Sun sign is ${by.Sun.signName} (${chart.meta.ayanamsaName} ayanamsa). Western astrology uses the tropical zodiac, about ${Math.round(chart.meta.ayanamsaValue)}° earlier, so it may name a different sign.`] }
  }
  if (/\b(nakshatra|birth star|janma nakshatra|star)\b/.test(q) && !Object.values(PLANET_WORDS).some((re) => re.test(q.replace(/\bmoon\b/, "")))) {
    const m = by.Moon
    return { lines: [`Your birth nakshatra is ${m.nakshatra}, pada ${m.pada}, ruled by ${m.nakshatraLord}. It sets the start of your Vimshottari dasha.`], links: [{ label: "Vimshottari Dasha", href: "/dasha/vimshottari" }] }
  }
  if (/\b(dasha|mahadasha|antardasha|bhukti|period am i|current period|running)\b/.test(q)) return dashaAnswer(chart, now)
  if (/\b(manglik|mangal dosha|kuja dosha)\b/.test(q)) {
    const m = chart.manglik
    const from = [m.fromLagna && "the Lagna", m.fromMoon && "the Moon", m.fromVenus && "Venus"].filter(Boolean)
    return {
      lines: [
        from.length ? `Yes: Mars (in your ${ORD(m.marsHouse)} house) makes the chart manglik counted from ${from.join(", ")}.` : `No: Mars is in your ${ORD(m.marsHouse)} house and the manglik condition is not met from the Lagna, the Moon or Venus.`,
        "Traditional exceptions and matching between two charts are shown in Match Making.",
      ],
      links: [{ label: "Yogas & Doshas", href: "/charts/yogas" }, { label: "Match Making", href: "/match-making" }],
    }
  }
  if (/\b(yoga|yogas|raj yoga|raja yoga|dhana)\b/.test(q)) {
    const present = leadingYogas(yogasOf(chart))
    const doshas = yogasOf(chart).filter((y) => y.present && y.category === "dosha")
    return {
      lines: [
        present.length ? `${present.length} yoga${present.length > 1 ? "s are" : " is"} present:` : "No yogas from the catalogue are present.",
        ...present.slice(0, 8).map((y) => `• ${y.name}${y.planets.length ? ` (${y.planets.join(", ")})` : ""}`),
        ...(present.length > 8 ? [`…and ${present.length - 8} more.`] : []),
        ...(doshas.length ? [`Doshas present: ${doshas.map((y) => y.name).join(", ")}.`] : []),
      ],
      links: [{ label: "Yogas & Doshas", href: "/charts/yogas" }],
    }
  }
  if (/\b(panchang|tithi|weekday|vara|karana)\b/.test(q)) {
    const p = chart.panchang
    return {
      lines: [`Birth Panchang: ${p.vara.name} (${p.vara.lord}), ${p.tithi.paksha} ${p.tithi.name}, ${p.nakshatra.name} nakshatra, ${p.yoga.name} yoga, ${p.karana.name} karana.`],
      links: [{ label: "D1 Lagna Chart", href: "/charts/d1" }],
    }
  }
  if (/\b(strong|strongest|weak|weakest|shadbala|strength)\b/.test(q)) {
    const s = chart.strength?.shadbala.planets
    if (!s) return { lines: ["Shadbala is not available for this chart (it is not computed at polar latitudes)."] }
    const rows = Object.entries(s).sort((a, b) => b[1].ratio - a[1].ratio)
    return {
      lines: [
        `By Shadbala relative to the required minimum, your strongest planet is ${rows[0][0]} (${rows[0][1].rupas.toFixed(2)} rupas, ×${rows[0][1].ratio.toFixed(2)}) and the weakest is ${rows[rows.length - 1][0]} (×${rows[rows.length - 1][1].ratio.toFixed(2)}).`,
        `Below the minimum: ${rows.filter(([, v]) => v.ratio < 1).map(([k]) => k).join(", ") || "none"}.`,
      ],
      links: [{ label: "Shadbala", href: "/calculations/shadbala" }],
    }
  }
  const houseNum = q.match(/\b(\d{1,2})(st|nd|rd|th)? (house|bhava|lord)\b/) ?? q.match(/\bhouse (\d{1,2})\b/)
  if (houseNum) {
    const n = Number(houseNum[1])
    if (/\blord\b/.test(q) && houseNum[3] === "lord") {
      const h = chart.houses.find((x) => x.house === n)
      if (h) return { lines: [`The lord of your ${ORD(n)} house (${h.signName}) is ${h.lord}.`, planetLine(by[h.lord])], links: [{ label: "House Report", href: "/charts/houses" }] }
    }
    return houseAnswer(chart, n)
  }
  const planets = PLANET_IDS.filter((id) => PLANET_WORDS[id].test(q))
  if (planets.length) {
    return { lines: planets.map((id) => planetLine(by[id])), links: [{ label: "Planetary Positions", href: "/charts/planets" }] }
  }
  if (glossary) return { lines: glossary.lines, links: glossary.links }

  return {
    lines: ["I could not match that question to your chart. Try one of the suggestions, or ask about a planet, a house, your Lagna, dasha, yogas or a term such as navamsa."],
  }
}
