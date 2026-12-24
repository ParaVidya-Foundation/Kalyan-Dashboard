import "server-only"
import type { Collection, School } from "@/lib/scripture/catalog"
import { readCommentary, readVerses } from "./connectors/gita-json"
import { readScannedGita } from "./connectors/scanned-gita"
import type { ReadFile, SourceFile, SourceLink, SourceResult } from "./connectors/types"
import { readParallels, readTranslation } from "./connectors/visvarupa"

/**
 * Everything Scripture AI knows about: sources with their licences, works with their gaps, and editions
 * with who wrote them. `pnpm scripture sync` copies this into the database and loads the editions.
 *
 * A new text needs one entry in EDITIONS (and a reader in ./connectors if its format is new). An
 * edition stays visible to administrators only until `public: true`, which needs a clear right.
 */

const CHECKED = "2026-12-24"
type Source = { name: string; url: string; licence: string; licence_url?: string; credit?: string; use: "store" | "link" | "rejected"; note: string }

export const SOURCES: Record<string, Source> = {
  "gita-initiative": { name: "The Gita Initiative (gita/gita)", url: "https://github.com/gita/gita", licence: "Unlicense (public domain dedication)", licence_url: "https://github.com/gita/gita/blob/main/LICENSE", credit: "Sanskrit text: The Gita Initiative", use: "store", note: "Only the Sanskrit is used. Its modern translations, word meanings and roman spelling belong to living or recent authors and are left out. Where it took its texts from is not stated." },
  visvarupa: { name: "Viśvarūpa Scripture Knowledge Graph", url: "https://github.com/HimanshuMohanty-Git24/visvarupa", licence: "CC BY 4.0 (links); sources keep their own", licence_url: "https://creativecommons.org/licenses/by/4.0/", credit: "Links between verses: Viśvarūpa, CC BY 4.0", use: "store", note: "A fixed copy is used, because the project is new and its first server is switched off." },
  "internet-archive": { name: "Internet Archive", url: "https://archive.org/details/the-bhagavad-gita_1901", licence: "Public domain, checked for each book", credit: "Scan: Internet Archive", use: "store", note: "Scans of old books. The date of death of each author and translator is checked first." },
  "sanskrit-wikisource": { name: "Sanskrit Wikisource", url: "https://sa.wikisource.org/", licence: "CC BY-SA 4.0", licence_url: "https://creativecommons.org/licenses/by-sa/4.0/", credit: "Text: contributors of Sanskrit Wikisource, CC BY-SA 4.0", use: "store", note: "Planned for the Vedas, Upanishads, epics and Puranas. It limits automated reading, so texts are fetched slowly and once." },
  sarit: { name: "SARIT", url: "https://github.com/sarit/SARIT-corpus", licence: "CC BY-SA 3.0 (stated in each text)", licence_url: "https://creativecommons.org/licenses/by-sa/3.0/", credit: "Text: SARIT, CC BY-SA 3.0", use: "store", note: "Planned as a second edition for comparison." },
  dcs: { name: "Digital Corpus of Sanskrit", url: "https://github.com/OliverHellwig/sanskrit", licence: "CC BY 4.0", licence_url: "https://creativecommons.org/licenses/by/4.0/", credit: "Oliver Hellwig: Digital Corpus of Sanskrit, CC BY 4.0", use: "store", note: "Planned for word forms and spellings." },
  gretil: { name: "GRETIL", url: "https://gretil.sub.uni-goettingen.de/gretil.html", licence: "CC BY-NC-SA 4.0", licence_url: "https://creativecommons.org/licenses/by-nc-sa/4.0/", use: "link", note: "Forbids commercial use. Two texts were checked." },
  muktabodha: { name: "Muktabodha Digital Library", url: "https://muktabodha.org/digital-library/", licence: "All rights reserved", use: "link", note: "The largest library of Tantras. Permission would have to be asked for." },
  "gita-supersite": { name: "Gita Supersite, IIT Kanpur", url: "https://www.gitasupersite.iitk.ac.in/", licence: "No licence for reuse found", use: "link", note: "Many commentaries and modern translations." },
  bori: { name: "BORI Critical Edition of the Mahabharata", url: "https://bori.ac.in/", licence: "All rights reserved", use: "link", note: "The electronic text may not be passed on." },
  "vedic-heritage": { name: "Vedic Heritage Portal", url: "https://vedicheritage.gov.in/", licence: "Not clear", use: "link", note: "Recitation and text of the Vedas, by the Government of India." },
  sanataniq: { name: "SanatanIQ API", url: "https://sanataniq.com/developers/", licence: "Own terms; key on request", use: "link", note: "Some of its text is written with AI. Not used as a source." },
  "vedic-scriptures-api": { name: "Vedic Scriptures API", url: "https://vedicscriptures.github.io/", licence: "Translations without permission", use: "rejected", note: "Only the Gita, with modern translations and commentaries whose owners were not asked." },
  "hinduism-scriptures-complete": { name: "hinduism-scriptures-complete (Hugging Face)", url: "https://huggingface.co/datasets/Tanuj32/hinduism-scriptures-complete", licence: "Labelled CC0, but repacks protected collections", use: "rejected", note: "The label does not match the terms of the collections inside it." },
  dharmicdata: { name: "DharmicData", url: "https://github.com/bhavykhatri/DharmicData", licence: "ODbL 1.0, origin of parts not cleared", use: "rejected", note: "Parts come from sites whose terms do not show permission." },
}

type Work = { title: string; sa?: string; in: Collection; gap: string; chapters?: number[] }
const LATER = (from: string) => `No text yet. Planned from ${from}.`
const wiki = LATER("Sanskrit Wikisource")
const purana = (title: string, sa: string, gap = wiki): Work => ({ title, sa, in: "purana", gap })
const upanishad = (title: string, sa: string, gap = wiki): Work => ({ title, sa, in: "upanishad", gap })

export const WORKS: Record<string, Work> = {
  "bhagavad-gita": { title: "Bhagavad Gita", sa: "श्रीमद्भगवद्गीता", in: "itihasa", gap: "No free Hindi translation was found.", chapters: [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78] },
  "valmiki-ramayana": { title: "Ramayana of Valmiki", sa: "वाल्मीकिरामायणम्", in: "itihasa", gap: wiki },
  mahabharata: { title: "Mahabharata", sa: "महाभारतम्", in: "itihasa", gap: "No text yet. Planned from SARIT, with Ganguli's translation. The critical edition (BORI) may not be used." },
  rigveda: { title: "Rigveda", sa: "ऋग्वेदः", in: "veda", gap: LATER("Sanskrit Wikisource, with Griffith's translation") },
  yajurveda: { title: "Yajurveda", sa: "यजुर्वेदः", in: "veda", gap: `${wiki} Shukla and Krishna are separate texts and will be kept apart.` },
  samaveda: { title: "Samaveda", sa: "सामवेदः", in: "veda", gap: wiki },
  atharvaveda: { title: "Atharvaveda", sa: "अथर्ववेदः", in: "veda", gap: wiki },
  "isha-upanishad": upanishad("Isha Upanishad", "ईशोपनिषद्"), "kena-upanishad": upanishad("Kena Upanishad", "केनोपनिषद्"), "katha-upanishad": upanishad("Katha Upanishad", "कठोपनिषद्"),
  "prashna-upanishad": upanishad("Prashna Upanishad", "प्रश्नोपनिषद्"), "mundaka-upanishad": upanishad("Mundaka Upanishad", "मुण्डकोपनिषद्"), "mandukya-upanishad": upanishad("Mandukya Upanishad", "माण्डूक्योपनिषद्"),
  "taittiriya-upanishad": upanishad("Taittiriya Upanishad", "तैत्तिरीयोपनिषद्"), "aitareya-upanishad": upanishad("Aitareya Upanishad", "ऐतरेयोपनिषद्"), "chandogya-upanishad": upanishad("Chandogya Upanishad", "छान्दोग्योपनिषद्"),
  "brihadaranyaka-upanishad": upanishad("Brihadaranyaka Upanishad", "बृहदारण्यकोपनिषद्"), "shvetashvatara-upanishad": upanishad("Shvetashvatara Upanishad", "श्वेताश्वतरोपनिषद्"),
  "minor-upanishads": upanishad("Minor Upanishads", "", "No text yet. Few have a translation that may be used."),
  "brahma-purana": purana("Brahma Purana", "ब्रह्मपुराणम्"), "padma-purana": purana("Padma Purana", "पद्मपुराणम्"), "vishnu-purana": purana("Vishnu Purana", "विष्णुपुराणम्"), "shiva-purana": purana("Shiva Purana", "शिवपुराणम्", `${wiki} Some lists of the eighteen name the Vayu Purana instead.`),
  "bhagavata-purana": purana("Bhagavata Purana", "श्रीमद्भागवतपुराणम्"), "narada-purana": purana("Narada Purana", "नारदपुराणम्"), "markandeya-purana": purana("Markandeya Purana", "मार्कण्डेयपुराणम्"), "agni-purana": purana("Agni Purana", "अग्निपुराणम्"),
  "bhavishya-purana": purana("Bhavishya Purana", "भविष्यपुराणम्"), "brahmavaivarta-purana": purana("Brahmavaivarta Purana", "ब्रह्मवैवर्तपुराणम्"), "linga-purana": purana("Linga Purana", "लिङ्गपुराणम्"), "varaha-purana": purana("Varaha Purana", "वराहपुराणम्"),
  "skanda-purana": purana("Skanda Purana", "स्कन्दपुराणम्"), "vamana-purana": purana("Vamana Purana", "वामनपुराणम्"), "kurma-purana": purana("Kurma Purana", "कूर्मपुराणम्"), "matsya-purana": purana("Matsya Purana", "मत्स्यपुराणम्"),
  "garuda-purana": purana("Garuda Purana", "गरुडपुराणम्"), "brahmanda-purana": purana("Brahmanda Purana", "ब्रह्माण्डपुराणम्"), "vayu-purana": purana("Vayu Purana", "वायुपुराणम्"), "devi-bhagavata-purana": purana("Devi Bhagavata Purana", "देवीभागवतपुराणम्"),
  upapuranas: purana("Other Upapuranas", "", "No text yet. Little of it is freely available."),
  "brahma-sutra": { title: "Brahma Sutras", sa: "ब्रह्मसूत्राणि", in: "vedanta", gap: "No text yet. Next: Thibaut's translations with Shankara and with Ramanuja. The translator of Madhva's comment still has to be cleared." },
  "nyaya-sutra": { title: "Nyaya Sutras", sa: "न्यायसूत्राणि", in: "darshana", gap: wiki }, "vaisheshika-sutra": { title: "Vaisheshika Sutras", sa: "वैशेषिकसूत्राणि", in: "darshana", gap: wiki },
  "samkhya-karika": { title: "Samkhya Karika", sa: "सांख्यकारिका", in: "darshana", gap: wiki }, "yoga-sutra": { title: "Yoga Sutras", sa: "योगसूत्राणि", in: "darshana", gap: wiki },
  "mimamsa-sutra": { title: "Mimamsa Sutras", sa: "मीमांसासूत्राणि", in: "darshana", gap: wiki },
  manusmriti: { title: "Manusmriti", sa: "मनुस्मृतिः", in: "dharma", gap: LATER("SARIT") }, "yajnavalkya-smriti": { title: "Yajnavalkya Smriti", sa: "याज्ञवल्क्यस्मृतिः", in: "dharma", gap: wiki },
  "shaiva-agamas": { title: "Shaiva Agamas and Tantras", in: "agama", gap: "No text yet. Most editions are protected; Muktabodha would have to give permission." },
  "vaishnava-agamas": { title: "Vaishnava Agamas (Pancharatra)", in: "agama", gap: "No text yet. Little of it is freely available." },
  "shakta-tantras": { title: "Shakta Tantras", in: "agama", gap: "No text yet. Planned: Mahanirvana Tantra in the translation of 1913." },
  stotras: { title: "Hymns (Stotras)", sa: "स्तोत्राणि", in: "stotra", gap: wiki },
}

const gita = (file: string, sha256: string): SourceFile => ({ url: `https://raw.githubusercontent.com/gita/gita/c6fce39595445768876ddbb8d1268a9c935e1d2b/data/${file}`, sha256 })
const visvarupa = (file: string, sha256: string): SourceFile => ({ url: `https://raw.githubusercontent.com/HimanshuMohanty-Git24/visvarupa/a0a62dd2657f61f59b6e64c5d39ef5b5ccf6b1fd/${file}`, sha256 })
const archive = (item: string, file: string, sha256: string): SourceFile => ({ url: `https://archive.org/download/${item}/${encodeURIComponent(file)}`, sha256 })

const VERSES = gita("verse.json", "bb599e666e552bd65080f1f8da6d488f067237f64091ab265978861cf3fadec7")
const COMMENTS = gita("commentary.json", "0389c0ab7ebe7ec35da23f7661f135828534aaad9f6c6de25028542f54b2ea50")
const SWARUPANANDA = visvarupa("packs/bhagavad-gita/english/swarupananda-1909/bg.jsonl", "5edf0a6b7c7f379fb597f758ca9412d14093f455da505f265769f8e79e0d504b")
const SASTRI = archive("the-bhagavad-gita_1901", "The Bhagavad Gita-1901_djvu.xml", "99fbc9036467c1e62112ca3d5603947dc882bcf27606081b224fa31b98ade171")
const SASTRI_PAGES = archive("the-bhagavad-gita_1901", "The Bhagavad Gita-1901_page_numbers.json", "030e4e62b024d047730b4c1bd4b8dd66e0b025a55cfe168ad85ce528953fb804")

export type Edition = {
  work: string; source: string; kind: "text" | "translation" | "commentary"; language: "sa" | "en" | "hi"; title: string; school?: School
  author?: string; translator?: string; year?: string; rights: string; numbering?: string; public?: boolean
  files: SourceFile[]
  load: (read: ReadFile) => Promise<SourceResult>
}

const sanskritComment = (name: string, author: string, title: string, school: School): Edition => ({
  work: "bhagavad-gita", source: "gita-initiative", kind: "commentary", language: "sa", title, author, school,
  rights: "The work itself is centuries old. This electronic copy probably comes from the Gita Supersite of IIT Kanpur, whose permission is not shown, so it waits for a decision.",
  files: [VERSES, COMMENTS],
  load: async (read) => readCommentary(await read(VERSES), await read(COMMENTS), name),
})

export const EDITIONS: Record<string, Edition> = {
  "gita-sanskrit": {
    work: "bhagavad-gita", source: "gita-initiative", kind: "text", language: "sa", title: "Bhagavad Gita, common text", public: true,
    rights: "Ancient text; the electronic copy is dedicated to the public domain (Unlicense).",
    numbering: "701 verses: chapter 13 begins with Arjuna's question, which many editions do not count.",
    files: [VERSES], load: async (read) => readVerses(await read(VERSES)),
  },
  "gita-swarupananda-en": {
    work: "bhagavad-gita", source: "visvarupa", kind: "translation", language: "en", title: "Srimad-Bhagavad-Gita", translator: "Swami Swarupananda", year: "1909", public: true,
    rights: "Public domain: published in 1909, and the translator died in 1906. Some attribute it to Sister Nivedita, who died in 1911.",
    files: [SWARUPANANDA], load: async (read) => readTranslation(await read(SWARUPANANDA), "bg"),
  },
  "gita-shankara-en": {
    work: "bhagavad-gita", source: "internet-archive", kind: "commentary", language: "en", title: "The Bhagavad Gita, with the commentary of Sri Sankaracharya", school: "advaita", author: "Shankara", translator: "A. Mahadeva Sastri", year: "1901", public: true,
    rights: "Public domain: published in 1901, and the translator died in 1926.",
    numbering: "Chapter 13 is numbered one lower than in the common text. Each piece holds the verse and the comment on it, read from a scan, with some reading errors.",
    files: [SASTRI, SASTRI_PAGES, SWARUPANANDA],
    load: async (read) => {
      const { pages } = JSON.parse(await read(SASTRI_PAGES)) as { pages: { leafNum: number; pageNumber: string }[] }
      const translation = new Map(readTranslation(await read(SWARUPANANDA), "bg").passages.map((p) => [p.address, p.content]))
      return readScannedGita(await read(SASTRI), Object.fromEntries(pages.map((p) => [p.leafNum, p.pageNumber])), translation, WORKS["bhagavad-gita"].chapters!.map((verses, i) => (i === 12 ? { verses, first: 2 } : { verses })))
    },
  },
  "gita-shankara-sa": sanskritComment("Sri Shankaracharya", "Shankara", "Gita Bhashya", "advaita"),
  "gita-ramanuja-sa": sanskritComment("Sri Ramanujacharya", "Ramanuja", "Gita Bhashya", "vishishtadvaita"),
  "gita-madhva-sa": sanskritComment("Sri Madhavacharya", "Madhva", "Gita Bhashya", "dvaita"),
  "gita-vallabha-sa": sanskritComment("Sri Vallabhacharya", "Vallabha school", "Tattvadipika", "shuddhadvaita"),
  "gita-abhinavagupta-sa": sanskritComment("Sri Abhinavgupta", "Abhinavagupta", "Gitartha Sangraha", "kashmir-shaiva"),
}

const PARALLELS = visvarupa("bridges/textual/parallels.jsonl", "bd1aa0ecf008bd2089bccbe1d30faff93cf763c3d96df6095da16819b1641e17")
export const LINKS: { work: string; source: string; file: SourceFile; load: (text: string) => SourceLink[] }[] = [{ work: "bhagavad-gita", source: "visvarupa", file: PARALLELS, load: (text) => readParallels(text, "bg") }]

export const sourceRows = () => Object.entries(SOURCES).map(([key, s]) => ({ key, name: s.name, url: s.url, licence: s.licence, licence_url: s.licence_url ?? null, credit: s.credit ?? "", use: s.use, note: s.note, checked_on: CHECKED }))
export const workRows = () => Object.entries(WORKS).map(([slug, w], sort) => ({ slug, title: w.title, title_sa: w.sa || null, collection: w.in, sort, gap: w.gap, chapters: w.chapters ?? [] }))
export const editionRow = (key: string, e: Edition) => ({ key, work: e.work, source: e.source, kind: e.kind, language: e.language, title: e.title, school: e.school ?? null, author: e.author ?? null, translator: e.translator ?? null, year: e.year ?? null, rights: e.rights, numbering: e.numbering ?? "" })
