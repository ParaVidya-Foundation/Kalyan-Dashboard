/** The calendar and the day: tithis, the 27 yogas, karanas, months, time units, and muhurta combinations. */
import type { EntryInput, Reference } from "../types"
import { at, bphs, charak, entry, kalyan, rao, ref } from "./helpers"

const MC = (note?: string): Reference => ref("muhurta-chintamani", note)
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`
const deg = (minutes: number) => `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, "0")}′`

// ---------------------------------------------------------------- tithis
const GROUP = ["Nanda", "Bhadra", "Jaya", "Rikta", "Purna"]
const TITHIS: [slug: string, term: string, dev: string, iast: string, n: number, lord: string, use: string, note?: string][] = [
  ["pratipada", "Pratipada", "प्रतिपदा", "pratipadā", 1, "Sun", "writing, drawing, farm work and craft; marriage is avoided"],
  ["dvitiya", "Dvitiya", "द्वितीया", "dvitīyā", 2, "Moon", "marriage, travel, official duties, building and ornaments"],
  ["tritiya", "Tritiya", "तृतीया", "tṛtīyā", 3, "Mars", "sculpture, cattle, a child's first food and moving into a house", "Akshaya Tritiya, in the bright half of Vaishakha, is held to be auspicious by itself."],
  ["chaturthi", "Chaturthi", "चतुर्थी", "caturthī", 4, "Mercury", "forceful acts; auspicious work is avoided", "Sacred to Ganesha: Vinayaka Chaturthi in the bright half, Sankashti in the dark."],
  ["panchami", "Panchami", "पञ्चमी", "pañcamī", 5, "Jupiter", "all auspicious work and marriage; lending money is avoided"],
  ["shashthi", "Shashthi", "षष्ठी", "ṣaṣṭhī", 6, "Venus", "trade, land, cattle, ornaments and building"],
  ["saptami", "Saptami", "सप्तमी", "saptamī", 7, "Saturn", "travel, vehicles, service, marriage and building"],
  ["ashtami", "Ashtami", "अष्टमी", "aṣṭamī", 8, "Rahu", "building, sculpture, farming, digging and contests"],
  ["navami", "Navami", "नवमी", "navamī", 9, "Sun", "forceful acts; auspicious work is avoided", "Rama Navami is an exception by custom, being a festival."],
  ["dashami", "Dashami", "दशमी", "daśamī", 10, "Moon", "worship, journeys, marriage and most good works"],
  ["ekadashi", "Ekadashi", "एकादशी", "ekādaśī", 11, "Mars", "fasting, religious work, building, marriage and festivals", "The main fasting day for devotees of Vishnu, twice a month. Rules for choosing the day differ between Smarta and Vaishnava traditions."],
  ["dvadashi", "Dvadashi", "द्वादशी", "dvādaśī", 12, "Mercury", "religious and lasting work; the Ekadashi fast is ended on it"],
  ["trayodashi", "Trayodashi", "त्रयोदशी", "trayodaśī", 13, "Jupiter", "marriage, fire rituals, travel and all good works"],
  ["chaturdashi", "Chaturdashi", "चतुर्दशी", "caturdaśī", 14, "Venus", "forceful acts; auspicious work is avoided", "Sacred to Shiva in the dark half."],
  ["purnima", "Purnima", "पूर्णिमा", "pūrṇimā", 15, "Saturn", "rituals, building, marriage and ornaments", "The full moon. Its nakshatra gives the lunar month its name."],
  ["amavasya", "Amavasya", "अमावस्या", "amāvasyā", 30, "Rahu", "rites for ancestors; new ventures are generally avoided", "The new moon. BPHS gives birth on it a chapter with remedies."],
]
const TITHI_ENTRIES = TITHIS.map(([slug, term, dev, iast, n, lord, use, note]) => {
  const group = GROUP[((n === 30 ? 15 : n) - 1) % 5]
  const from = n === 30 ? 348 : (n - 1) * 12
  return entry("panchang", "beginner", slug, `${term} (tithi)`, dev, iast, n === 15 ? "full moon" : n === 30 ? "new moon" : `${ord(n)} lunar day`,
    n === 15 ? "The full-moon day: the Moon is 168° to 180° ahead of the Sun." : n === 30 ? "The new-moon day: the last 12° before the Moon meets the Sun." : `The ${ord(n)} lunar day of each fortnight, of the ${group} group.`,
    `${term} is a [[tithi]]. ${n === 15 ? "It ends the bright half." : n === 30 ? "It ends the dark half, and in the amanta calendar the month." : "It comes twice a month, once in the bright half (shukla) and once in the dark (krishna)."} It belongs to the ${group} group of [[tithi-groups|tithis]]. Charak lists it as suited to ${use}.`,
    [charak("Ch. 26", "Acts suited to each tithi."), rao("Ch. 1, section 1.3.8", "The lords of the tithis."), ...(n === 30 ? [bphs(86, undefined, "Birth on Amavasya and its remedy.")] : slug === "chaturdashi" ? [bphs(87, undefined, "Birth on Krishna Chaturdashi and its remedy.")] : [])],
    {
      facts: [["Group", group], ["Lord", lord], ["Moon ahead of the Sun", n === 15 || n === 30 ? `${from}°–${from + 12}°` : `${from}°–${from + 12}° bright, ${from + 180}°–${from + 192}° dark`]],
      application: "Judge the tithi with its fortnight. The bright half from the 10th on and the dark half up to the 5th, when the Moon is strong, are preferred.",
      caution: note, related: ["tithi", "tithi-groups", "paksha"], tags: ["tithi"], tool: "/panchang",
      aliases: slug === "purnima" ? ["Purnima", "Pournami", "full moon", "Poornima"] : slug === "amavasya" ? ["Amavasya", "new moon", "Amavasai"] : [term],
    })
})

// ---------------------------------------------------------------- the 27 yogas
const NITYA: [term: string, dev: string, iast: string, meaning: string, bad?: string][] = [
  ["Vishkambha", "विष्कम्भ", "viṣkambha", "support, door-bolt", "avoid the first 3 ghatis"], ["Priti", "प्रीति", "prīti", "affection"], ["Ayushman", "आयुष्मान्", "āyuṣmān", "long-lived"], ["Saubhagya", "सौभाग्य", "saubhāgya", "good fortune"], ["Shobhana", "शोभन", "śobhana", "splendid"],
  ["Atiganda", "अतिगण्ड", "atigaṇḍa", "great knot", "avoid the first 6 ghatis"], ["Sukarma", "सुकर्मा", "sukarmā", "of good deeds"], ["Dhriti", "धृति", "dhṛti", "steadiness"], ["Shula", "शूल", "śūla", "spike, pain", "avoid the opening ghatis (commonly 5)"], ["Ganda", "गण्ड", "gaṇḍa", "knot", "avoid the first 6 ghatis"],
  ["Vriddhi", "वृद्धि", "vṛddhi", "growth"], ["Dhruva", "ध्रुव", "dhruva", "fixed"], ["Vyaghata", "व्याघात", "vyāghāta", "blow", "avoid the opening ghatis (lists give up to 9)"], ["Harshana", "हर्षण", "harṣaṇa", "gladdening"], ["Vajra", "वज्र", "vajra", "thunderbolt, diamond", "avoid the first 3 ghatis (some say 9)"],
  ["Siddhi", "सिद्धि", "siddhi", "success"], ["Vyatipata", "व्यतीपात", "vyatīpāta", "calamity", "avoid the whole yoga"], ["Variyan", "वरीयान्", "varīyān", "choicest"], ["Parigha", "परिघ", "parigha", "iron bar", "avoid the first half"], ["Shiva", "शिव", "śiva", "auspicious"],
  ["Siddha", "सिद्ध", "siddha", "accomplished"], ["Sadhya", "साध्य", "sādhya", "attainable"], ["Shubha", "शुभ", "śubha", "auspicious"], ["Shukla", "शुक्ल", "śukla", "bright"], ["Brahma", "ब्रह्म", "brahma", "of Brahma"], ["Indra", "इन्द्र", "indra", "of Indra"], ["Vaidhriti", "वैधृति", "vaidhṛti", "holding apart", "avoid the whole yoga"],
]
const VERIFIED_AVOID = new Set(["Vishkambha", "Atiganda", "Ganda", "Vajra", "Vyatipata", "Parigha", "Vaidhriti"])
const NITYA_ENTRIES = NITYA.map(([name, dev, iast, meaning, bad], i) =>
  entry("panchang", "intermediate", `nitya-${name.toLowerCase()}`, `${name} (nitya yoga)`, dev, iast, meaning,
    `The ${ord(i + 1)} of the 27 daily yogas, from the sum of the Sun's and Moon's longitudes. ${bad ? "Counted as difficult for new beginnings." : "Counted as favourable."}`,
    `${name} is the ${ord(i + 1)} [[panchang-yoga|panchang yoga]]. It runs while the Sun's and Moon's sidereal longitudes add up to between ${deg(i * 800)} and ${deg((i + 1) * 800)}. ${bad ? `It is one of the nine treated as harmful in [[muhurta]]; the usual advice is to ${bad}.` : "It is one of the eighteen treated as favourable for good work."}`,
    [charak("Ch. 26", VERIFIED_AVOID.has(name) ? "The rule for the harmful yogas." : "The yogas are either auspicious or not; names those to avoid."), ...(bad ? [MC("Lists the yogas and the parts to avoid.")] : [])],
    { etymology: `The name means “${meaning}”.`, facts: [["Number", `${i + 1} of 27`], ["Sun + Moon", `${deg(i * 800)} – ${deg((i + 1) * 800)}`], ["Nature", bad ? "difficult" : "favourable"], ...(bad ? [["Avoid", bad.replace("avoid ", "")] as [string, string]] : [])], related: ["panchang-yoga", "muhurta"], tags: ["nitya-yoga"], tool: "/panchang", caution: bad && !VERIFIED_AVOID.has(name) ? "The number of ghatis to avoid differs between almanacs." : undefined }))

// ---------------------------------------------------------------- karanas
const KARANAS: [term: string, dev: string, iast: string, lord: string, kind: "moving" | "fixed", use: string][] = [
  ["Bava", "बव", "bava", "Indra", "moving", "lasting and health-giving work"], ["Balava", "बालव", "bālava", "Brahma", "moving", "religious work and study"], ["Kaulava", "कौलव", "kaulava", "Mitra", "moving", "friendship and alliances"], ["Taitila", "तैतिल", "taitila", "Aryaman", "moving", "building and work for esteem"],
  ["Gara", "गर", "gara", "Earth", "moving", "farming, sowing and house work"], ["Vanija", "वणिज", "vaṇija", "Shri", "moving", "trade and partnership"],
  ["Shakuni", "शकुनि", "śakuni", "Kali", "fixed", "medicine and planetary rites"], ["Chatushpada", "चतुष्पद", "catuṣpada", "the Bull", "fixed", "cattle, ancestors and public duty"], ["Naga", "नाग", "nāga", "the Serpents", "fixed", "study and firm or forceful work"], ["Kimstughna", "किंस्तुघ्न", "kiṃstughna", "Vayu", "fixed", "auspicious and ritual work"],
]
const FIXED_AT: Record<string, string> = { Shakuni: "second half of Krishna Chaturdashi", Chatushpada: "first half of Amavasya", Naga: "second half of Amavasya", Kimstughna: "first half of Shukla Pratipada" }
const KARANA_ENTRIES = KARANAS.map(([name, dev, iast, lord, kind, use]) =>
  entry("panchang", "intermediate", `${name.toLowerCase()}-karana`, `${name} karana`, dev, iast, kind === "fixed" ? "a fixed half-tithi" : "a moving half-tithi",
    kind === "fixed" ? `One of the four fixed karanas, once a month: ${FIXED_AT[name]}.` : "One of the seven moving karanas, which repeat eight times in a lunar month.",
    kind === "fixed" ? `${name} is a [[karana]], half of a [[tithi]]. It occurs once in each lunar month, in the ${FIXED_AT[name]}. It is suited to ${use}.` : `${name} is a [[karana]], half of a [[tithi]]. The seven moving karanas, ending with [[vishti]], run in order from the second half of Shukla Pratipada. It is suited to ${use}.`,
    [ref("brihat-samhita", "Names the karanas, their lords and uses.", "The chapter on karanas"), ...(kind === "fixed" ? [charak("Ch. 26", "The uses of the four fixed karanas.")] : [])],
    { facts: [["Kind", kind], ["Presiding deity", lord]], related: ["karana", "tithi", "vishti"], tags: ["karana"], tool: "/panchang" }))

// ---------------------------------------------------------------- calendar
const cal = (level: "beginner" | "intermediate" | "advanced", slug: string, term: string, dev: string, iast: string, english: string, short: string, meaning: string, refs: Reference[], more: Partial<EntryInput> = {}) =>
  entry("panchang", level, slug, term, dev, iast, english, short, meaning, refs, more)
const CR = (note: string) => ref("calendar-reform-1955", note, undefined, "modern")

const CALENDAR: EntryInput[] = [
  cal("beginner", "tithi-groups", "Tithi groups", "नन्दादि तिथि", "nandādi tithi", "Nanda, Bhadra, Jaya, Rikta, Purna", "Five groups of tithis repeating every five days: Nanda, Bhadra, Jaya, Rikta and Purna.",
    "[[tithi|Tithis]] are sorted by five. The name tells the mood: joy, good, victory, emptiness, fullness. Rikta tithis are avoided for auspicious beginnings.",
    [charak("Ch. 26", "The groups and their uses.")],
    { facts: [["Nanda (1, 6, 11)", "celebration, arts, building"], ["Bhadra (2, 7, 12)", "marriage, travel, vehicles"], ["Jaya (3, 8, 13)", "contests, medicine"], ["Rikta (4, 9, 14)", "forceful acts only"], ["Purna (5, 10, 15, 30)", "marriage, journeys, rites; new moon apart"]], related: ["tithi", "siddha-tithi", "dagdha-tithi"], aliases: ["Nanda tithi", "Rikta tithi", "Purna tithi", "Jaya tithi", "Bhadra tithi"] }),
  cal("intermediate", "tithi-kshaya-vriddhi", "Kshaya and Vriddhi tithi", "क्षय / वृद्धि तिथि", "kṣaya / vṛddhi tithi", "a lost or repeated lunar day", "A tithi that touches no sunrise (kshaya) or two sunrises (vriddhi).",
    "A [[tithi]] lasts from about 19 to 26 hours, because the Moon's speed changes. A civil day takes the tithi running at sunrise. A short tithi may begin and end between two sunrises and is “lost”; a long one may cover two sunrises and is “repeated”.",
    [ref("surya-siddhanta", "The reckoning of tithis."), CR("Explains the civil use of tithis.")],
    { related: ["tithi", "udaya-tithi"], aliases: ["Kshaya tithi", "Vriddhi tithi", "Tithi kshaya"] }),
  cal("beginner", "udaya-tithi", "Udaya tithi", "उदया तिथि", "udayā tithi", "tithi at sunrise", "The tithi running at local sunrise, which names the day in the Hindu calendar.",
    "Since tithis begin at any hour, the day is named after the one present at [[sunrise-udaya|sunrise]]. Many festivals follow it, but some need the tithi at another time: Janmashtami at midnight, Diwali in the evening.",
    [CR("Describes the rule.")], { examples: ["Dashami ends at 7:10 and sunrise is at 6:30: the day is Dashami, although Ekadashi runs for most of it."], related: ["tithi", "tithi-kshaya-vriddhi", "pradosha"] }),
  cal("beginner", "sunrise-udaya", "Sunrise (Udaya)", "सूर्योदय", "sūryodaya", "start of the day", "In Jyotisha the day begins at local sunrise, not at midnight.",
    "The weekday, the planetary [[hora-lord|hours]], [[rahu-kalam]], [[choghadiya]] and the special lagnas all count from local sunrise. A birth at 3 a.m. on a civil Tuesday therefore belongs to Monday.",
    [bphs(5, "2–8", "Counts the special lagnas from sunrise."), kalyan("Sunrise is computed for the chosen place.")],
    { schools: [{ school: "Upper edge with refraction", view: "The moment the Sun's edge is seen. Used by most almanacs." }, { school: "Centre of the disc", view: "Preferred by some traditional schools; two to four minutes later." }], related: ["vara", "ghati", "hora-lord"], aliases: ["Suryodaya", "sunrise"] }),
  cal("beginner", "masa", "Masa", "मास", "māsa", "month", "A month: lunar from new or full moon, or solar from one sankranti to the next.",
    "The lunar month has 30 [[tithi|tithis]] and about 29.53 days. It takes its name from the [[nakshatra]] near which the full moon falls: Chaitra from [[chitra]], Vaishakha from [[vishakha]], and so on. The solar month is the Sun's stay in one sign.",
    [CR("Lunar and solar months."), rao("Ch. 1", "Solar and lunar reckoning.")],
    { facts: [["1–4", "Chaitra, Vaishakha, Jyeshtha, Ashadha"], ["5–8", "Shravana, Bhadrapada, Ashvina, Kartika"], ["9–12", "Margashirsha, Pausha, Magha, Phalguna"]], schools: [{ school: "Amanta", view: "Month ends at the new moon. Gujarat, Maharashtra and the south." }, { school: "Purnimanta", view: "Month ends at the full moon. Most of north India. The dark half carries the next month's name." }], related: ["adhika-masa", "purnima", "amavasya", "sankranti", "samvatsara"], aliases: ["Amanta", "Purnimanta", "lunar month", "Hindu month"] }),
  cal("beginner", "adhika-masa", "Adhika masa", "अधिक मास", "adhika māsa", "added month", "A lunar month without a sankranti, added about every 32½ months to keep lunar and solar years together.",
    "Twelve lunar months are about 11 days shorter than the solar year. When the Sun does not change sign during a lunar month, that month is counted as extra, and the next takes the same name.",
    [CR("The rule and its history."), ref("surya-siddhanta", "Intercalary months.")],
    { rules: ["No [[sankranti]] between two new moons: the month is adhika.", "Two sankrantis between two new moons: the month is kshaya (lost), which is very rare."], application: "Marriages and other new undertakings are usually put off; devotion and charity are encouraged. It is also called Purushottama masa.", related: ["masa", "sankranti"], aliases: ["Adhik maas", "Purushottama masa", "Mala masa", "Kshaya masa", "leap month"] }),
  cal("beginner", "sankranti", "Sankranti", "संक्रान्ति", "saṅkrānti", "the Sun's entry into a sign", "The moment the Sun enters a new sidereal sign; there are twelve a year.",
    "Each sankranti begins a solar [[masa|month]]. Makara Sankranti, the entry into [[makara]] in mid-January, is the best known. Several hours around it are set aside for bathing and giving, and avoided for starting work.",
    [bphs(90, undefined, "Birth at Sankranti and its remedy."), CR("Solar months.")],
    { caution: "Makara Sankranti once coincided with the winter solstice. Because of precession the two are now more than three weeks apart.", related: ["masa", "ayana", "surya", "gochara"], aliases: ["Sankranthi", "Sankramana", "Makara Sankranti"] }),
  cal("intermediate", "ayana", "Ayana", "अयन", "ayana", "half-year course of the Sun", "The Sun's northward (Uttarayana) and southward (Dakshinayana) courses, six months each.",
    "Uttarayana, when the Sun moves north, is the day of the gods and favoured for sacred beginnings; Dakshinayana is their night. The word is also the source of [[ayanamsa]].",
    [ref("vedanga-jyotisha", "Reckons from the solstices."), charak("Ch. 4", "Describes the northward course.")],
    { schools: [{ school: "Astronomical", view: "From solstice to solstice: about 21 December and 21 June." }, { school: "Calendar custom", view: "From Makara Sankranti and Karka Sankranti, in mid-January and mid-July." }], related: ["sankranti", "ayana-bala", "ritu", "ayanamsa"], aliases: ["Uttarayana", "Dakshinayana", "Uttarayan"] }),
  cal("beginner", "ritu", "Ritu", "ऋतु", "ṛtu", "season", "One of the six seasons of the Indian year, two months each.",
    "The seasons are Vasanta (spring), Grishma (summer), Varsha (rains), Sharad (autumn), Hemanta (early winter) and Shishira (late winter). BPHS links each to a graha, and they serve in lost horoscopy to guess the time of birth.",
    [bphs(3, "45–46", "Seasons of the grahas."), ref("vedanga-jyotisha", "The six seasons.")],
    { facts: [["Venus", "Vasanta"], ["Sun, Mars", "Grishma"], ["Moon", "Varsha"], ["Mercury", "Sharad"], ["Jupiter", "Hemanta"], ["Saturn", "Shishira"]], related: ["ayana", "masa"], aliases: ["Hindu seasons"] }),
  cal("intermediate", "samvatsara", "Samvatsara", "संवत्सर", "saṃvatsara", "year; one of sixty named years", "A year in the 60-year cycle of Jupiter, each with a name from Prabhava to Akshaya.",
    "Jupiter takes about 12 years to circle the zodiac and Saturn about 30; both return together in 60. Each year of the cycle has a name and a character used in almanacs and in the resolve (sankalpa) spoken before rites.",
    [ref("brihat-samhita", "Jupiter's cycle and the names of the years.", "The chapter on Jupiter's course"), CR("The two reckonings of the cycle.")],
    { schools: [{ school: "South India", view: "The names simply follow the solar or lunar year, one after another." }, { school: "North India", view: "The names follow Jupiter's mean motion, so one is dropped about every 85 years." }], related: ["guru", "masa", "vikram-samvat"], aliases: ["Jovian year", "60-year cycle"] }),
  cal("beginner", "vikram-samvat", "Vikram Samvat and Shaka", "विक्रम संवत् / शक", "vikrama saṃvat / śaka", "the two common eras", "The two main Indian eras: Vikram Samvat (57 years ahead of the Common Era) and Shaka (78 behind).",
    "Almanacs date years by one or both eras. The Shaka era is also used in India's national calendar and in most astronomical works.",
    [CR("The eras in use.")],
    { derivation: "Vikram year = CE year + 57 (56 before the new year in spring). Shaka year = CE year − 78 (79 before the new year).", examples: ["June 2026: Vikram 2083, Shaka 1948."], schools: [{ school: "New year in Chaitra", view: "North India, for both eras." }, { school: "New year in Kartika", view: "Gujarat, for Vikram Samvat." }], related: ["samvatsara", "masa"], aliases: ["Vikram Samvat", "Shaka Samvat", "Saka era"] }),
  cal("beginner", "ghati", "Ghati", "घटी", "ghaṭī", "24 minutes", "A traditional unit of time: a sixtieth of a day, or 24 minutes.",
    "The day of 24 hours has 60 ghatis, also called ghatika, danda or nadi. Two ghatis make one [[muhurta-unit|muhurta]], and 2½ make one hour. Old horoscopes give the birth time in ghatis after sunrise ([[ishta-kala]]).",
    [ref("surya-siddhanta", "Divisions of time."), charak("Ch. 4", "A muhurta is two ghatis or 48 minutes.")],
    { facts: [["1 day", "60 ghatis"], ["1 ghati", "60 vighatis = 24 minutes"], ["1 vighati", "24 seconds"], ["1 hour", "2½ ghatis"]], examples: ["12 ghatis 30 vighatis = 5 hours."], related: ["vighati", "muhurta-unit", "ishta-kala"], aliases: ["Ghatika", "Ghadi", "Danda", "Nazhika"] }),
  cal("intermediate", "vighati", "Vighati", "विघटी", "vighaṭī", "24 seconds", "A sixtieth of a ghati: 24 seconds. Also called pala.",
    "One vighati holds six pranas (breaths) of four seconds each. During one prana the sky turns through one minute of arc.",
    [ref("surya-siddhanta", "Divisions of time."), charak("Ch. 2", "Six asus make a pala of 24 seconds.")], { related: ["ghati", "pranapada"], aliases: ["Vinadi"] }),
  cal("intermediate", "ishta-kala", "Ishta kala", "इष्ट काल", "iṣṭa kāla", "time since sunrise", "The birth time counted from local sunrise, in ghatis and vighatis.",
    "Ishta kala is the starting figure in a hand-made horoscope: with it and the Sun's position, the [[lagna]] and [[bhava-lagna|special lagnas]] are found.",
    [charak("Ch. 11", "Uses it for Pranapada.")], { derivation: "(Birth time − sunrise) in hours × 2½ = ghatis.", examples: ["Sunrise 6:12, birth 11:12: 5 hours, so 12 ghatis 30 vighatis."], related: ["ghati", "sunrise-udaya", "lagna"], aliases: ["Ishta kaal"] }),
  cal("beginner", "muhurta-unit", "Muhurta (unit)", "मुहूर्त", "muhūrta", "48 minutes", "A thirtieth of a day, about 48 minutes; fifteen fall in the day and fifteen in the night.",
    "Each of the 30 muhurtas has a name and nature. Since day and night change length with the season, so does the muhurta: each is a fifteenth of the actual day or night.",
    [charak("Ch. 4", "A muhurta is two ghatis."), ref("vedanga-jyotisha", "Uses the unit.")], { related: ["muhurta", "ghati", "abhijit-muhurta", "brahma-muhurta"] }),
  cal("beginner", "janma-nakshatra", "Janma nakshatra", "जन्म नक्षत्र", "janma nakṣatra", "birth star", "The nakshatra the Moon occupied at birth.",
    "The birth star decides the first [[vimshottari-dasha|dasha]], the [[tarabala|tara]] of each day, much of [[ashtakoota|matching]], and by custom the first sound of a child's name. Birthdays are kept on it in much of south India.",
    [bphs(46, "12–16", "The dasha begins from it."), at("phaladeepika", "Ch. 26", undefined, "Transits counted from it, and the sounds of the quarters.")],
    { related: ["nakshatra", "chandra", "tarabala", "special-nakshatras"], aliases: ["birth star", "Janma tara", "Natchathiram"] }),
]

// ---------------------------------------------------------------- muhurta
const mu = (level: "beginner" | "intermediate" | "advanced", slug: string, term: string, dev: string, iast: string, english: string, short: string, meaning: string, refs: Reference[], more: Partial<EntryInput> = {}) =>
  entry("muhurta", level, slug, term, dev, iast, english, short, meaning, refs, { ...more, related: ["muhurta", ...(more.related ?? [])] })
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const byDay = (v: string[]) => DAYS.map((d, i): [string, string] => [d, v[i]])

const MUHURTA: EntryInput[] = [
  mu("beginner", "yamaganda", "Yamaganda", "यमगण्ड", "yamagaṇḍa", "Jupiter's eighth of the day", "A daily eighth of the daytime avoided for new beginnings in South India, beside Rahu Kalam.",
    "One of three daily periods printed in southern almanacs, with [[rahu-kalam]] and [[gulika-kalam]]. It lasts an eighth of the time from sunrise to sunset.",
    [ref("prashna-marga", "Part of the southern tradition of the day's divisions."), kalyan("The Panchang page shows it.")],
    { facts: byDay(["5th part", "4th part", "3rd part", "2nd part", "1st part", "7th part", "6th part"]), examples: ["With sunrise at 6:00 and sunset at 18:00, Thursday's Yamaganda is 6:00–7:30."], related: ["rahu-kalam", "gulika-kalam", "yamaghantaka"], aliases: ["Yamagandam", "Yemagandam"], tool: "/panchang" }),
  mu("beginner", "brahma-muhurta", "Brahma muhurta", "ब्राह्म मुहूर्त", "brāhma muhūrta", "the hour before dawn", "The second-last muhurta of the night, from about 96 to 48 minutes before sunrise.",
    "The quiet period before dawn, praised for waking, study, prayer and meditation. It is a discipline of daily life rather than a time for worldly beginnings.",
    [ref("monier-williams", "The word.", undefined, "modern"), kalyan("Working definition: the 14th muhurta of the night.")], { examples: ["Sunrise 6:00 with a 12-hour night: 4:24 to 5:12."], related: ["muhurta-unit", "sunrise-udaya"] }),
  mu("beginner", "godhuli", "Godhuli", "गोधूलि", "godhūli", "cow-dust time", "The minutes around sunset; accepted for weddings when no better lagna is found.",
    "Named after the dust raised by cattle coming home. A traditional concession in marriage timing.",
    [MC("Accepts it for marriage.")], { caution: "Texts give different lengths, and limit it by weekday and by the Moon's house.", related: ["vivaha-muhurta", "sandhya"], aliases: ["Godhuli lagna", "Godhuli muhurta"] }),
  mu("intermediate", "pradosha", "Pradosha", "प्रदोष", "pradoṣa", "nightfall", "The period just after sunset; also the evening worship of Shiva on Trayodashi.",
    "As a time, it is the first part of the night. As a vow, it falls on the [[trayodashi]] that covers nightfall, twice a month.", [MC("Uses the term for nightfall.")], { related: ["trayodashi", "sandhya", "udaya-tithi"], aliases: ["Pradosh"] }),
  mu("intermediate", "sandhya", "Sandhya", "सन्ध्या", "sandhyā", "twilight, junction", "The junction of day and night: three ghatis before sunrise and three after sunset.",
    "A time for prayer, not for starting work. BPHS counts birth in it among the conditions to be examined for [[balarishta]].",
    [bphs(9, "14", "The definition.")], { etymology: "sandhi, junction.", related: ["sunrise-udaya", "godhuli", "balarishta", "ghati"] }),
  mu("intermediate", "nakshatra-classes", "Classes of nakshatras for work", "नक्षत्र संज्ञा", "nakṣatra saṃjñā", "fixed, movable, fierce, mixed, swift, soft, sharp", "Seven classes of nakshatras by nature, each suited to certain work.",
    "In [[muhurta]] the [[nakshatra]] is chosen to match the act: a fixed star for a house, a swift one for trade, a soft one for friendship. Each class also has a matching weekday.",
    [charak("Ch. 26", "The seven classes and their work."), MC("The classical source for muhurta.")],
    { facts: [["Dhruva (fixed), Sunday", "Rohini, the three Uttaras: foundations, sowing"], ["Chara (movable), Monday", "Punarvasu, Swati, Shravana, Dhanishta, Shatabhisha: travel"], ["Ugra (fierce), Tuesday", "Bharani, Magha, the three Purvas: force"], ["Mishra (mixed), Wednesday", "Krittika, Vishakha: fire rites, mixed work"], ["Kshipra (swift), Thursday", "Ashwini, Pushya, Hasta, Abhijit: trade, study"], ["Mridu (soft), Friday", "Mrigashira, Chitra, Anuradha, Revati: arts, friendship"], ["Tikshna (sharp), Saturday", "Ardra, Ashlesha, Jyeshtha, Mula: severe acts"]], related: ["nakshatra", "nakshatra-directions", "vara"], aliases: ["Dhruva nakshatra", "Chara nakshatra", "Ugra nakshatra", "Mridu nakshatra", "Kshipra nakshatra", "Tikshna nakshatra", "Mishra nakshatra"] }),
  mu("intermediate", "nakshatra-directions", "Facing of nakshatras", "ऊर्ध्वमुख / अधोमुख / तिर्यङ्मुख", "ūrdhvamukha / adhomukha / tiryaṅmukha", "upward, downward, level", "Three classes of nakshatras by the way they face: up, down or level.",
    "A star that faces up suits what rises, one that faces down suits what is dug, and one that faces level suits what moves along.",
    [charak("Ch. 26")],
    { facts: [["Upward", "Rohini, Ardra, Pushya, the Uttaras, Shravana, Dhanishta, Shatabhisha: towers, flags, coronation"], ["Downward", "Bharani, Krittika, Ashlesha, Magha, the Purvas, Vishakha, Mula: wells, foundations"], ["Level", "Ashwini, Mrigashira, Punarvasu, Hasta, Chitra, Swati, Anuradha, Jyeshtha, Revati: travel, roads, ploughing"]], related: ["nakshatra-classes", "nakshatra"], aliases: ["Urdhvamukha", "Adhomukha", "Tiryangmukha"] }),
  mu("beginner", "sarvartha-siddhi-yoga", "Sarvartha Siddhi yoga", "सर्वार्थ सिद्धि योग", "sarvārtha siddhi yoga", "success in all aims", "A good combination of weekday and nakshatra, held to favour any undertaking.",
    "The best known of the weekday–[[nakshatra]] combinations, printed in most almanacs.",
    [charak("Ch. 26", "The full list."), MC("The combination.")],
    { facts: byDay(["Ashwini, Pushya, Hasta, Mula, the Uttaras", "Rohini, Mrigashira, Pushya, Anuradha, Shravana", "Ashwini, Krittika, Ashlesha, Uttara Bhadrapada", "Krittika, Rohini, Mrigashira, Hasta, Anuradha", "Ashwini, Punarvasu, Pushya, Anuradha, Revati", "Ashwini, Punarvasu, Anuradha, Shravana, Revati", "Rohini, Swati, Shravana"]), caution: "It does not remove a serious fault such as a bad lagna, [[vishti]] or an eclipse.", related: ["amrita-siddhi-yoga", "siddha-yoga-day", "mrityu-yoga", "vara"], aliases: ["Sarvarth Siddhi"] }),
  mu("beginner", "amrita-siddhi-yoga", "Amrita Siddhi yoga", "अमृत सिद्धि योग", "amṛta siddhi yoga", "nectar of success", "One nakshatra for each weekday that together make a highly favourable day.",
    "A stricter relative of [[sarvartha-siddhi-yoga]].", [charak("Ch. 26")],
    { facts: byDay(["Hasta", "Shravana (Mrigashira in other lists)", "Ashwini", "Anuradha", "Pushya", "Revati", "Rohini"]), caution: "Some pairs are avoided for particular acts: Thursday–Pushya for marriage, Tuesday–Ashwini for entering a house, Saturday–Rohini for travel.", related: ["sarvartha-siddhi-yoga", "guru-pushya-yoga"] }),
  mu("intermediate", "siddha-yoga-day", "Siddha yoga (weekday)", "सिद्ध योग", "siddha yoga", "accomplished day", "A good weekday–nakshatra pair, such as Mula on Sunday or Shravana on Monday.",
    "One of the weekday and [[nakshatra]] pairs that support any work.", [charak("Ch. 26")],
    { facts: byDay(["Mula", "Shravana", "Uttara Bhadrapada", "Krittika", "Punarvasu", "Purva Phalguni", "Swati"]), caution: "Not the same as the 21st [[nitya-siddha|nitya yoga]].", related: ["sarvartha-siddhi-yoga", "nitya-siddha"] }),
  mu("intermediate", "mrityu-yoga", "Mrityu yoga (weekday)", "मृत्यु योग", "mṛtyu yoga", "adverse day", "An adverse weekday–nakshatra pair, avoided above all for journeys.",
    "The opposite of [[amrita-siddhi-yoga]].", [charak("Ch. 26")],
    { facts: byDay(["Anuradha", "Uttara Ashadha", "Shatabhisha", "Ashwini", "Mrigashira", "Ashlesha", "Hasta"]), caution: "The name is severe but the rule only advises choosing another day.", related: ["amrita-siddhi-yoga", "sarvartha-siddhi-yoga"] }),
  mu("beginner", "guru-pushya-yoga", "Guru Pushya and Ravi Pushya", "गुरु पुष्य / रवि पुष्य", "guru puṣya / ravi puṣya", "Pushya on Thursday or Sunday", "The Moon in Pushya on a Thursday or Sunday; popular for buying gold, starting study and medicine.",
    "[[pushya]] is held to be good for all work but marriage. On Jupiter's day or the Sun's day it is prized further.",
    [charak("Ch. 26", "Pushya is suited to all good acts other than marriage; Thursday–Pushya and Sunday–Pushya are among the listed combinations.")], { related: ["pushya", "amrita-siddhi-yoga", "vara"], aliases: ["Guru Pushya Amrit", "Ravi Pushya", "Pushya Nakshatra yoga"] }),
  mu("intermediate", "ravi-yoga", "Ravi yoga", "रवि योग", "ravi yoga", "the Sun's yoga", "A favourable day when the Moon's nakshatra is 4th, 6th, 9th, 10th, 13th or 20th from the Sun's.",
    "Said to remove many small faults in a day, as sunlight removes darkness.", [MC("The usual source.")], { caution: "A different rule from Raman's [[yoga|natal yoga]] of the same name.", related: ["surya", "nakshatra", "sarvartha-siddhi-yoga"] }),
  mu("intermediate", "tripushkara-yoga", "Tripushkara and Dvipushkara yoga", "त्रिपुष्कर / द्विपुष्कर योग", "tripuṣkara / dvipuṣkara yoga", "threefold and twofold", "Combinations of weekday, tithi and nakshatra said to repeat what happens, three times or twice.",
    "Gains and losses alike are believed to recur, so the days are used for buying and avoided for anything one would not want again.",
    [MC("The usual source.")],
    { rules: ["Weekday: Sunday, Tuesday or Saturday.", "Tithi: Bhadra group (2, 7, 12).", "Tripushkara: Krittika, Punarvasu, Uttara Phalguni, Vishakha, Uttara Ashadha or Purva Bhadrapada.", "Dvipushkara: Mrigashira, Chitra or Dhanishta."], related: ["tithi-groups", "vara", "nakshatra"], aliases: ["Tripushkar", "Dwipushkar"] }),
  mu("intermediate", "siddha-tithi", "Siddha tithi", "सिद्धा तिथि", "siddhā tithi", "tithi and weekday in accord", "A tithi group on its matching weekday, such as Purna on Thursday; removes smaller faults.",
    "Each of the [[tithi-groups]] has a day on which it works best.", [charak("Ch. 26")],
    { facts: [["Friday", "Nanda (1, 6, 11)"], ["Wednesday", "Bhadra (2, 7, 12)"], ["Tuesday", "Jaya (3, 8, 13)"], ["Saturday", "Rikta (4, 9, 14)"], ["Thursday", "Purna (5, 10, 15)"]], related: ["tithi-groups", "dagdha-tithi"] }),
  mu("intermediate", "dagdha-tithi", "Dagdha tithi", "दग्धा तिथि", "dagdhā tithi", "burnt tithi", "A tithi made unfit by its weekday or by the Sun's sign.",
    "Dagdha means “burnt”. Several unrelated rules use the word, so the almanac's own rule should be checked.",
    [charak("Ch. 26", "Weekday combinations, including Krakacha."), MC("Tithis burnt by the solar month.")],
    { rules: ["Krakacha: the numbers of the weekday (Sunday = 1) and the tithi add up to 13, for example Sunday with the 12th.", "By weekday: Nanda on Sunday and Tuesday, Bhadra on Monday and Friday, Jaya on Wednesday, Rikta on Thursday, Purna on Saturday.", "By solar month: certain tithis are burnt while the Sun is in a given pair of signs."], related: ["tithi-groups", "siddha-tithi"], aliases: ["Krakacha", "Krakacha yoga", "Dagdha yoga"] }),
  mu("intermediate", "disha-shula", "Disha shula", "दिशाशूल", "diśāśūla", "thorn in the direction", "The direction to avoid for travel on each weekday.",
    "A common travel rule: to set out towards the “thorn” invites trouble.", [charak("Ch. 26", "Travel and weekdays."), MC("Rules for journeys.")],
    { facts: [["East", "Monday, Saturday"], ["South", "Thursday"], ["West", "Friday, Sunday"], ["North", "Tuesday, Wednesday"]], caution: "Daily travel and urgent need are not covered by the rule.", related: ["vara"], aliases: ["Disha shool", "Dishashool", "Soolam"] }),
  mu("advanced", "varjyam", "Varjyam and Amrita kala", "वर्ज्य / अमृत काल", "varjya / amṛta kāla", "part of a nakshatra to avoid or choose", "Four ghatis in each nakshatra to avoid (varjyam), and four that are favourable (amrita kala).",
    "Each [[nakshatra]] has a fixed starting point for its harmful part, called visha ghati or varjyam. It is scaled to the actual length of the nakshatra that day.",
    [at("phaladeepika", "Ch. 13", "8", "Counts birth in the visha ghati among harmful conditions."), MC("Lists the starting points.")], { derivation: "Start = listed ghati ÷ 60 × length of the nakshatra; duration = 4 ÷ 60 of that length, about 96 minutes.", related: ["nakshatra", "rahu-kalam"], aliases: ["Varjya", "Visha ghati", "Thyajyam", "Tyajya", "Amrit kaal"] }),
  mu("intermediate", "durmuhurta", "Durmuhurta", "दुर्मुहूर्त", "durmuhūrta", "unfavourable muhurta", "Certain of the fifteen daytime muhurtas that are avoided, depending on the weekday.",
    "Each lasts a fifteenth of the daytime, about 48 minutes; most weekdays have one or two.", [MC("Names of the muhurtas and those to avoid."), kalyan("Shown in many almanacs.")], { related: ["muhurta-unit", "rahu-kalam"], aliases: ["Dur Muhurtam"] }),
  mu("intermediate", "gandanta-types", "Tithi, nakshatra and lagna gandanta", "त्रिविध गण्डान्त", "trividha gaṇḍānta", "three kinds of junction", "Gandanta occurs at junctions of tithis, nakshatras and lagnas, each with its own width.",
    "Beyond the familiar water–fire junction of signs, [[gandanta]] has three kinds. All are avoided in [[muhurta]], and BPHS gives remedies for birth in them.",
    [bphs(92, undefined, "The three kinds and their remedies."), charak("Ch. 26", "Widths used in muhurta.")],
    { facts: [["Nakshatra gandanta", "end of Ashlesha, Jyeshtha, Revati; start of Magha, Mula, Ashwini"], ["Lagna gandanta", "last ½ ghati of Cancer, Scorpio, Pisces; first ½ ghati of Leo, Sagittarius, Aries"], ["Tithi gandanta", "last ghati of Purna tithis; first of Nanda tithis"]], related: ["gandanta", "abhukta-mula", "tithi-groups"], aliases: ["Tithi gandanta", "Lagna gandanta", "Nakshatra gandanta"] }),
  mu("advanced", "abhukta-mula", "Abhukta Mula", "अभुक्त मूल", "abhukta mūla", "unconsumed Mula", "The junction of Jyeshtha and Mula, traditionally treated with a rite for a child born in it.",
    "The last ghatis of [[jyeshtha]] and the first of [[mula]] form the most feared [[gandanta]]. BPHS gives it a chapter and prescribes a pacifying rite.",
    [bphs(93, undefined, "Abhukta Mula and its rite."), at("phaladeepika", "Ch. 13", "8", "Results by the quarter of Mula, the fourth being fortunate.")],
    { schools: [{ school: "Length", view: "Given as one, two, four or eight ghatis on each side in different texts." }], caution: "The old advice to give up or not see such a child has no place today, and Phaladeepika itself says that a child who survives birth in gandanta becomes a king.", status: "uncertain", related: ["gandanta", "gandanta-types", "mula", "jyeshtha"], aliases: ["Mool dosha", "Mula dosha", "Gand Mool"] }),
  mu("intermediate", "vivaha-muhurta", "Vivaha muhurta", "विवाह मुहूर्त", "vivāha muhūrta", "time for marriage", "Choosing a time for a wedding, by month, tithi, nakshatra, lagna and the couple's own stars.",
    "The most detailed branch of [[muhurta]]. The almanac is judged first, then the lagna of the moment, then its fit with both charts.",
    [MC("The chapter on marriage."), charak("Ch. 26", "The general principles.")],
    { rules: ["Avoid [[adhika-masa]], combust Jupiter or Venus, eclipses, [[vishti]] and Rikta [[tithi-groups|tithis]].", "Prefer Rohini, Mrigashira, Magha, the three Uttaras, Hasta, Swati, Anuradha, Mula and Revati.", "Check [[tarabala]] and [[chandrabala]] for both.", "Choose a lagna with benefics in kendras and trikonas, malefics in the 3rd, 6th and 11th, and the 7th empty."], caution: "Regional rules differ, above all on months and on the strength of the Sun and Jupiter.", related: ["tarabala", "chandrabala", "ashtakoota", "godhuli", "nakshatra-classes"], aliases: ["marriage muhurta", "Shubh vivah muhurat"] }),
  mu("intermediate", "griha-pravesha", "Griha pravesha", "गृह प्रवेश", "gṛha praveśa", "entering a new home", "Choosing a time to move into a house, by nakshatra, tithi, month and lagna.",
    "Texts separate a first entry (apurva), a return after travel (sapurva) and entry after repairs (dvandva).",
    [MC("The chapter on entering a house."), charak("Ch. 26", "Lists nakshatras used for entry.")], { rules: ["Prefer the fixed and soft [[nakshatra-classes|nakshatras]].", "Avoid Rikta tithis, new moon and Tuesday.", "Prefer a fixed rising sign."], related: ["nakshatra-classes", "sthira-rashi", "tithi-groups"], aliases: ["housewarming muhurta"] }),
  mu("beginner", "upanayana", "Upanayana and Vidyarambha", "उपनयन / विद्यारम्भ", "upanayana / vidyārambha", "initiation and first lesson", "Two childhood rites, the sacred thread and the start of learning, for which times are chosen.",
    "Mercury and Jupiter, the [[budha|graha of study]] and the [[guru|teacher]], should be strong. Vasanta Panchami and Vijaya Dashami are accepted for first lessons without further search.",
    [MC("The chapters on the samskaras.")], { related: ["guru", "budha", "panchami"], aliases: ["sacred thread ceremony", "Vidyarambha", "Aksharabhyasa"] }),
]

export const ALMANAC_ENTRIES: EntryInput[] = [...TITHI_ENTRIES, ...NITYA_ENTRIES, ...KARANA_ENTRIES, ...CALENDAR, ...MUHURTA]
