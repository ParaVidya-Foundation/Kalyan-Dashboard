/** Enrichment of the generated families: grahas, signs, houses, nakshatras and vargas. */
import type { EntryInput } from "../../types"
import type { Enrichment } from "./index"
import { at, bphs, charak, mw, ref } from "../helpers"

type Facts = NonNullable<EntryInput["facts"]>

// ---------------------------------------------------------------- grahas
const G: Record<string, { deity: string; tissue: string; taste: string; unit: string; season: string; dig: string; need: string; transit: string; vedha: string; desc: string; rules?: string[] }> = {
  surya: { deity: "Agni (fire)", tissue: "bones", taste: "pungent", unit: "half-year (ayana)", season: "Grishma (summer)", dig: "10th house", need: "6½ rupas", transit: "3, 6, 10, 11", vedha: "3–6", desc: "honey-coloured eyes, a square build, pitta, thin hair" },
  chandra: { deity: "Varuna (water)", tissue: "blood", taste: "salty", unit: "muhurta (48 minutes)", season: "Varsha (rains)", dig: "4th house", need: "6 rupas", transit: "1, 3, 6, 7, 10, 11", vedha: "3–6", desc: "a round body, good looks, sweet speech, a changeable mind, vata and kapha" },
  mangala: { deity: "Subrahmanya", tissue: "marrow", taste: "bitter", unit: "day", season: "Grishma (summer)", dig: "10th house", need: "5 rupas", transit: "3, 6, 11", vedha: "3–6", desc: "red eyes, a slim waist, a quick temper, generosity, pitta" },
  budha: { deity: "Vishnu", tissue: "skin", taste: "mixed", unit: "season (ritu, two months)", season: "Sharad (autumn)", dig: "1st house", need: "7 rupas", transit: "2, 4, 6, 8, 10, 11", vedha: "3–6", desc: "an attractive body, wit, words with many meanings, a mix of the three humours" },
  guru: { deity: "Indra", tissue: "fat", taste: "sweet", unit: "month", season: "Hemanta (early winter)", dig: "1st house", need: "6½ rupas", transit: "2, 5, 7, 9, 11", vedha: "7", desc: "a large body, tawny hair and eyes, kapha, learning in the shastras" },
  shukra: { deity: "Shachi (Indrani)", tissue: "reproductive fluid", taste: "sour", unit: "fortnight", season: "Vasanta (spring)", dig: "4th house", need: "5½ rupas", transit: "1, 2, 3, 4, 5, 8, 9, 11, 12", vedha: "8", desc: "charm, bright eyes, curly hair, poetry, kapha and vata" },
  shani: { deity: "Brahma", tissue: "muscles", taste: "astringent", unit: "year", season: "Shishira (late winter)", dig: "7th house", need: "5 rupas", transit: "3, 6, 11", vedha: "5", desc: "a long thin body, tawny eyes, large teeth, slowness, vata" },
}
const NODES = { transit: "3, 6, 10, 11" }

// ---------------------------------------------------------------- signs as lagna, from BPHS ch. 34
const LAGNA: Record<string, [verse: string, good: string, bad: string, maraka: string, note: string]> = {
  mesha: ["19–22", "Jupiter, Sun", "Saturn, Mercury, Venus", "Venus", "Saturn and Jupiter do not make a yoga by joining alone, though they own a trikona and a kendra."],
  vrishabha: ["23–24", "Saturn, Sun, Mercury", "Jupiter, Venus, Moon", "Jupiter, Moon, Venus, Mars", "Saturn alone gives raja yoga, as lord of the 9th and 10th."],
  mithuna: ["25–26", "Venus", "Mars, Jupiter, Sun", "Moon", "Jupiter with Saturn behaves as for Mesha lagna."],
  karka: ["27–28", "Mars, Jupiter, Moon", "Venus, Mercury", "Saturn", "Mars is the yogakaraka, as lord of the 5th and 10th."],
  simha: ["29–30", "Mars, Jupiter, Sun", "Mercury, Venus, Saturn", "Saturn, Moon", "Jupiter and Venus do not make a yoga by joining alone."],
  kanya: ["31–32", "Mercury, Venus", "Mars, Jupiter, Moon", "Venus", "Mercury with Venus gives yoga. The Sun acts by its association."],
  tula: ["33–34", "Saturn, Mercury", "Jupiter, Sun, Mars", "Mars", "The Moon with Mercury gives raja yoga. Venus is neutral."],
  vrishchika: ["35–36", "Jupiter, Moon", "Venus, Mercury, Saturn", "Venus", "The Sun and Moon together are yogakarakas. Mars is neutral."],
  dhanu: ["37–38", "Mars, Sun", "Venus", "Saturn, Venus", "The Sun with Mercury gives yoga. Jupiter is neutral."],
  makara: ["39–40", "Venus, Mercury", "Mars, Jupiter, Moon", "Mars and the other malefics named", "Venus alone gives the best yoga. The Sun is neutral."],
  kumbha: ["41–42", "Venus, Saturn", "Jupiter, Moon, Mars", "Jupiter, Sun, Mars", "Venus alone gives raja yoga. Mercury is middling."],
  meena: ["43–44", "Mars, Moon", "Saturn, Venus, Sun, Mercury", "Saturn, Mercury", "Mars with Jupiter gives yoga. Mars does not kill by itself."],
}
const SIGN: Record<string, [verse: string, colour: string, size: string, kind: string, time: string, guna: string, home: string]> = {
  mesha: ["6–7", "blood-red", "large", "quadruped", "night", "rajas", "hills"],
  vrishabha: ["8", "white", "long", "quadruped", "night", "", "villages; trade"],
  mithuna: ["9–9½", "", "even", "biped", "night", "", "villages"],
  karka: ["10–11", "pale red", "bulky", "many-footed, watery", "night", "sattva", "woods and water"],
  simha: ["12", "white", "large", "quadruped", "day", "sattva", "forests"],
  kanya: ["13–14", "variegated", "medium", "biped", "day", "tamas", "hills"],
  tula: ["15–16½", "black", "medium", "biped", "day", "rajas", "land"],
  vrishchika: ["15–16½", "reddish-brown", "slender", "many-footed", "day", "", "holes; water and land"],
  dhanu: ["17–18½", "tawny", "even", "biped, then quadruped", "night", "sattva", "land"],
  makara: ["19–20", "variegated", "large", "quadruped, then footless", "night", "tamas", "forests and land"],
  kumbha: ["21–21½", "deep brown", "medium", "biped", "day", "tamas", "deep water"],
  meena: ["22–24", "", "medium", "footless, watery", "night", "sattva", "water"],
}

// ---------------------------------------------------------------- houses
const HOUSE: [name: string, karaka: string, body: string, from: string, arudha: string, lordRule: string][] = [
  ["Tanu", "Sun", "head", "", "arudha-lagna", "The lagna lord in a kendra or trikona supports health and standing."],
  ["Dhana", "Jupiter", "face, right eye, mouth", "", "dhana-pada", "The 2nd lord in the 11th, or exchanged with its lord, favours saving."],
  ["Sahaja", "Mars", "arms, throat, right ear", "3rd from Mars: siblings", "vikrama-pada", "Malefics here give drive; benefics give good relations with siblings."],
  ["Bandhu", "Moon", "chest, heart", "4th from the Moon: mother", "sukha-pada", "Judge home from the house, mother from the Moon as well."],
  ["Putra", "Jupiter", "stomach, upper belly", "5th from Jupiter: children", "mantra-pada", "The 5th lord joined with a kendra lord gives raja yoga."],
  ["Ari", "Mars", "hips, intestines", "6th from Mercury: maternal uncle", "shatru-pada", "Malefics here overcome enemies; a strong 6th lord away from dusthanas can strengthen them."],
  ["Yuvati", "Venus", "lower abdomen", "7th from Venus: spouse", "dara-pada", "Judge with Venus and the navamsha before saying anything of marriage."],
  ["Randhra", "Saturn", "private parts", "8th from Saturn: longevity", "mrityu-pada", "Lordship of the 8th is not counted as a fault for the Sun and Moon (BPHS 34.2–7)."],
  ["Dharma", "Jupiter", "thighs", "9th from the Sun: father", "bhagya-pada", "The 9th lord joined with the 10th lord is the best raja yoga."],
  ["Karma", "Mercury", "knees", "10th from the Sun: father's work", "rajya-pada", "The navamsha sign lord of the 10th lord shows the trade (Phaladeepika, ch. 5)."],
  ["Labha", "Jupiter", "shins, left ear", "11th from the Moon and Sun", "labha-pada", "Every graha gives gain here, each in its own way."],
  ["Vyaya", "Saturn", "feet, left eye", "12th from Saturn", "upapada", "Benefics here mean spending on good causes, malefics waste."],
]

// ---------------------------------------------------------------- nakshatras: class (Charak ch. 26) and birth result (Brihat Jataka ch. 16)
const N: [slug: string, cls: string, face: string, verse: string, moon: string][] = [
  ["ashwini", "Kshipra (swift)", "level", "1", "fond of ornament, good-looking, liked, skilful, intelligent"],
  ["bharani", "Ugra (fierce)", "down", "1", "finishes what is begun, truthful, healthy, able"],
  ["krittika", "Mishra (mixed)", "down", "2", "a large appetite, bright presence, wide fame"],
  ["rohini", "Dhruva (fixed)", "up", "2", "truthful, clean, well-spoken, steady, handsome"],
  ["mrigashira", "Mridu (soft)", "level", "3", "restless, able, timid, a good speaker, active, well off"],
  ["ardra", "Tikshna (sharp)", "up", "3", "proud and quick to anger, slow to thank"],
  ["punarvasu", "Chara (movable)", "level", "4", "patient, good-natured, quiet, content with little"],
  ["pushya", "Kshipra (swift)", "up", "5", "calm, liked, learned, well off, charitable"],
  ["ashlesha", "Tikshna (sharp)", "down", "5", "keeps apart, eats anything, crafty"],
  ["magha", "Ugra (fierce)", "down", "6", "many helpers, wealth, respect for gods and ancestors, enterprise"],
  ["purva-phalguni", "Ugra (fierce)", "down", "6", "sweet speech, generosity, good looks, travel, service of the great"],
  ["uttara-phalguni", "Dhruva (fixed)", "up", "7", "liked, earns by learning, lives in comfort"],
  ["hasta", "Kshipra (swift)", "level", "7", "active, resourceful, bold; the text adds harsher traits"],
  ["chitra", "Mridu (soft)", "level", "8", "colourful clothes and flowers, fine eyes and limbs"],
  ["swati", "Chara (movable)", "level", "8", "mild, self-controlled, good at trade, kind, well-spoken"],
  ["vishakha", "Mishra (mixed)", "down", "9", "bright, clear in speech, good at earning, envious, argumentative"],
  ["anuradha", "Mridu (soft)", "level", "9", "well off, lives away from home, cannot bear hunger, wanders"],
  ["jyeshtha", "Tikshna (sharp)", "level", "10", "few friends, cheerful, virtuous, quick-tempered"],
  ["mula", "Tikshna (sharp)", "down", "10", "proud, rich, comfortable, harmless to others, firm"],
  ["purva-ashadha", "Ugra (fierce)", "down", "11", "a pleasing spouse, pride, loyalty to friends"],
  ["uttara-ashadha", "Dhruva (fixed)", "up", "11", "modest, knows dharma, many friends, grateful, liked"],
  ["shravana", "Chara (movable)", "up", "12", "prosperous, learned, a generous spouse, fame"],
  ["dhanishta", "Chara (movable)", "up", "12", "generous, rich, brave, fond of music, yet greedy for money"],
  ["shatabhisha", "Chara (movable)", "up", "13", "blunt, truthful, overcomes enemies, rash, independent"],
  ["purva-bhadrapada", "Ugra (fierce)", "down", "13", "some sorrow, clear speech, skill with money, thrift"],
  ["uttara-bhadrapada", "Dhruva (fixed)", "up", "14", "a good speaker, happy, with children and grandchildren, virtuous"],
  ["revati", "Mridu (soft)", "level", "14", "well formed, liked, brave, honest, well off"],
]
const USE: Record<string, string> = {
  Dhruva: "lasting work: foundations, planting, coronation", Chara: "travel, vehicles, gardens", Ugra: "force and confrontation only", Mishra: "fire rites and mixed work",
  Kshipra: "trade, study, ornaments, medicine", Mridu: "friendship, arts, clothes, marriage rites", Tikshna: "severe acts only",
}
const RAJJU = ["Pada", "Uru", "Nabhi", "Kantha", "Shiras", "Kantha", "Nabhi", "Uru", "Pada"]
const VEDHA: Record<number, string> = {}
const cap = (s: string) => s.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ")
N.forEach((_, i) => {
  const n = i + 1
  // Pairs add up to 19, 28 or 37; Mrigashira, Chitra and Dhanishta form a group of three.
  const sum = n <= 4 || (n >= 15 && n <= 18) ? 19 : (n >= 6 && n <= 9) || (n >= 19 && n <= 22) ? 28 : 37
  const pair = [5, 14, 23].includes(n) ? [5, 14, 23].filter((x) => x !== n) : [sum - n]
  VEDHA[i] = pair.map((x) => cap(N[x - 1][0])).join(", ")
})

// ---------------------------------------------------------------- vargas: BPHS verses, rulers, weight among the sixteen
const V: Record<string, { verse: string; use: string; rulers?: string; weight: string; example?: string }> = {
  hora: { verse: "5–6", use: "1–8", rulers: "Sun and Moon", weight: "1", example: "10° Aries (odd): first half, the Sun's hora. 10° Taurus (even): first half, the Moon's hora." },
  drekkana: { verse: "7–8", use: "1–8", rulers: "Narada, Agastya, Durvasa", weight: "1", example: "12° Gemini: second third, so the 5th sign from Gemini, Libra." },
  chaturthamsha: { verse: "9", use: "1–8", rulers: "Sanaka, Sananda, Kumara, Sanatana", weight: "½", example: "16° Leo: third quarter, so the 7th from Leo, Aquarius." },
  saptamsha: { verse: "10–11", use: "1–8", rulers: "Kshara, Kshira, Dadhi, Ajya, Ikshurasa, Madya, Shuddha Jala (reversed in even signs)", weight: "½", example: "10° Taurus (even): third part, counted from the 7th sign Scorpio: Capricorn." },
  navamsha: { verse: "12", use: "1–8", rulers: "Deva, Manushya, Rakshasa in turn", weight: "3", example: "17° Leo (fixed): sixth part, counted from the 9th sign Aries: Virgo." },
  dashamsha: { verse: "13–14", use: "1–8", rulers: "the ten guardians of the directions, from Indra", weight: "½", example: "14° Aries (odd): fifth part, counted from Aries: Leo." },
  dvadashamsha: { verse: "15", use: "1–8", rulers: "Ganesha, Ashvini Kumaras, Yama, Sarpa, repeated", weight: "½", example: "6° Cancer: third part, counted from Cancer: Virgo." },
  shodashamsha: { verse: "16", use: "1–8", rulers: "Brahma, Vishnu, Shiva, Surya, repeated", weight: "2", example: "4° Aries (movable): third part, counted from Aries: Gemini." },
  vimshamsha: { verse: "17–21", use: "1–8", weight: "½", example: "4° Taurus (fixed): third part, counted from Sagittarius: Aquarius." },
  chaturvimshamsha: { verse: "22–23", use: "1–8", weight: "½", example: "3° Aries (odd): third part, counted from Leo: Libra." },
  saptavimshamsha: { verse: "24–26", use: "1–8", weight: "½", example: "2° Leo (fire): second part, counted from Aries: Taurus." },
  trimshamsha: { verse: "27–28", use: "1–8", rulers: "Agni, Vayu, Indra, Kubera, Varuna", weight: "1", example: "12° Aries (odd): the third part, 10°–18°, ruled by Jupiter: Sagittarius." },
  khavedamsha: { verse: "29–30", use: "1–8", weight: "½", example: "2° Taurus (even): third part, counted from Libra: Sagittarius." },
  akshavedamsha: { verse: "31–32", use: "1–8", weight: "½", example: "2°10′ Leo (fixed): fourth part (each is 0°40′), counted from Leo: Scorpio." },
  shashtyamsha: { verse: "33–41", use: "1–8", rulers: "sixty names, from Ghora", weight: "4", example: "BPHS rule: double the degrees in the sign, divide by 12, add 1. Venus at 13°25′ Capricorn: 26.8 ÷ 12 leaves 2, so the 3rd sign, Pisces." },
}

const pairs = <T,>(o: Record<string, T>, f: (v: T, k: string) => Enrichment[string]): Enrichment => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]))

export const FAMILY_ENRICHMENT: Enrichment = {
  ...pairs(G, (g) => ({
    facts: [["Deity", g.deity], ["Body tissue", g.tissue], ["Taste", g.taste], ["Time unit", g.unit], ["Season", g.season], ["Best angle (dig bala)", g.dig], ["Shadbala needed", g.need], ["Good transits from the Moon", g.transit], ["Appearance in BPHS", g.desc]] as Facts,
    references: [bphs(3, "10–11", "Names; benefic and malefic."), bphs(3, "16–34", "Deity, sex, element, guna, build, tissue, time and taste."), bphs(3, "49–55", "Exaltation, moolatrikona and natural friendships."), bphs(27, "32–33", "Strength required."), at("phaladeepika", "Ch. 26", g.vedha, "Houses good in transit."), mw("Meaning of the name.")],
    related: ["shadbala", "gochara", "graha-guna", "graha-dhatu"],
  })),
  rahu: { facts: [["Good transits from the Moon", NODES.transit]], references: [bphs(3, "11", "Counted as a malefic."), bphs(34, "16–17", "Gives results of the house it is in and the lord it joins; can become a yogakaraka."), at("phaladeepika", "Ch. 26", "2", "Transits as for the Sun."), ref("surya-siddhanta", "The node and eclipses.")], rules: ["Read a node first by its house and by the grahas joined with it.", "In a kendra with a trikona lord, or in a trikona with a kendra lord, it becomes a yogakaraka."], related: ["grahana", "mean-true-node"] },
  ketu: { facts: [["Good transits from the Moon", NODES.transit]], references: [bphs(3, "11", "Counted as a malefic."), bphs(34, "16–17", "Gives results of the house it is in and the lord it joins; can become a yogakaraka."), at("phaladeepika", "Ch. 26", "2", "Transits as for the Sun."), ref("surya-siddhanta", "The node and eclipses.")], rules: ["Read a node first by its house and by the grahas joined with it.", "In a kendra with a trikona lord, or in a trikona with a kendra lord, it becomes a yogakaraka."], related: ["grahana", "mean-true-node"] },
  ...pairs(SIGN, (s, k) => {
    const l = LAGNA[k]
    return {
      facts: [["Colour", s[1]], ["Build", s[2]], ["Kind", s[3]], ["Strong by", s[4]], ["Guna", s[5]], ["Haunts", s[6]], ["As lagna: favourable", l[1]], ["As lagna: unfavourable", l[2]], ["As lagna: maraka", l[3]]].filter(([, v]) => v) as Facts,
      rules: [`As lagna: ${l[4]}`],
      references: [bphs(4, s[0], "The description of the sign."), bphs(34, l[0], "Favourable and unfavourable grahas when it rises."), charak("Ch. 5", "Qualities of the signs."), mw("Meaning of the sign's name.")],
      schools: [{ school: "BPHS", view: "The lists of favourable and unfavourable grahas given here." }, { school: "Modern teachers", view: "Many adjust the lists for a graha's second sign or its strength. The rule behind them is in [[functional-nature]]." }],
      related: ["functional-nature", "rashi-tattva", "shirshodaya"],
    }
  }),
  ...Object.fromEntries(HOUSE.map(([name, karaka, body, from, arudha, rule], i) => {
    const n = i + 1
    return [`house-${n}`, {
      facts: [["Name in BPHS", name], ["Karaka in BPHS", karaka], ["Body part", body], ...(from ? [["Also judged", from]] : [])] as Facts,
      rules: [rule, "A house does well when its lord or a benefic occupies or aspects it, and badly under malefics alone."],
      derivation: n === 1 ? "The sign rising at birth is the 1st house." : `Count ${n} signs from the lagna, with the lagna as 1. For a relative or a matter, count again from its own house or karaka.`,
      references: [bphs(11, "2–13", "What the houses show."), bphs(11, "14–16", "How to judge a house."), bphs(24, `${i * 12 + 1}–${i * 12 + 12}`, `The lord of this house in each of the twelve houses.`), bphs(32, "31–34", "The karakas of the houses."), ...(from ? [bphs(7, "39–43", "Houses counted from the karakas.")] : []), at("phaladeepika", "Ch. 1", "10–16", "Names and matters of the houses.")],
      related: [arudha, "bhavesha", "bhavat-bhavam", "kalapurusha"],
    }]
  })),
  ...Object.fromEntries(N.map(([slug, cls, face, verse, moon], i) => [slug, {
    facts: [["Class for work", cls], ["Good for", USE[cls.split(" ")[0]]], ["Facing", face], ["Moon here (Brihat Jataka)", moon], ["Rajju", RAJJU[i % 9]], ["Vedha with", VEDHA[i]]] as Facts,
    references: [at("brihat-jataka", "Ch. 16", verse, "The nature of one born with the Moon here. The notes say the result is full only when the Moon is strong."), charak("Ch. 26", "Its class and facing in muhurta."), charak("Ch. 27", "Its gana, yoni and nadi in matching."), bphs(46, "12–16", "Vimshottari lords by nakshatra."), mw("Meaning of the name.")],
    related: ["nakshatra-classes", "janma-nakshatra", "nakshatra-lord"],
  }])),
  ...pairs(V, (v) => ({
    facts: [["Weight among sixteen vargas", `${v.weight} of 20`], ...(v.rulers ? [["Rulers of the parts", v.rulers]] : [])] as Facts,
    examples: v.example ? [v.example] : [],
    references: [bphs(6, v.verse, "The method and rulers."), bphs(7, v.use, "The matter it is used for."), bphs(7, "21–25", "Its weight in Vimshopaka strength."), charak("Ch. 10")],
    related: ["vimshopaka-bala", "vaisheshikamsha"],
  })),
  "rashi-chart": { references: [bphs(6, "2–4", "First of the sixteen divisions."), bphs(7, "1–8", "Used for the body and everything in general.")], related: ["chart-styles", "vimshopaka-bala"], facts: [["Weight among sixteen vargas", "3½ of 20"]] },
  varga: { references: [bphs(6, undefined, "The sixteen divisions."), bphs(7, "1–8", "What each is used for."), charak("Ch. 10"), mw()], rules: ["Read the rashi chart first. A varga refines what the rashi chart promises.", "Choose the varga by the matter: D9 marriage, D10 work, D7 children, D12 parents, D24 learning.", "Look at the lagna of the varga, its lord, and the karaka of the matter there."], schools: [{ school: "As a chart", view: "The varga has its own lagna and houses, and is read like a chart." }, { school: "As dignity only", view: "The varga shows only the dignity of each graha; houses are read in the rashi chart." }], related: ["vimshopaka-bala", "shadvarga"] },
  shodashavarga: { references: [bphs(6, "2–4", "The names."), bphs(6, "42–53", "Groups and the titles."), bphs(7, "21–25", "Weights of the sixteen.")], related: ["vimshopaka-bala", "vaisheshikamsha", "shadvarga"] },
}
