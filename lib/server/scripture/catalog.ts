import "server-only"
import type { Chapters } from "@/lib/scripture/refs"
import { ABOUT } from "@/lib/scripture/about"
import type { Collection, School } from "@/lib/scripture/catalog"
import { readCommentary, readVerses } from "./connectors/gita-json"
import { readScannedGita } from "./connectors/scanned-gita"
import type { ReadFile, SourceFile, SourceLink, SourceResult } from "./connectors/types"
import { alignSutras, correct, gutenbergBook, partOf, readCantos, readNumbered, ROMAN_LINE, wikisourcePage, type Options, type Shape } from "./connectors/numbered"
import { readDevanagari, readParallels, readTranslation } from "./connectors/visvarupa"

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
  "project-gutenberg": { name: "Project Gutenberg", url: "https://www.gutenberg.org/", licence: "Public domain, checked for each book", licence_url: "https://www.gutenberg.org/policy/permission.html", credit: "Digital text: Project Gutenberg volunteers", use: "store", note: "Proofread books. Only the book itself is kept, without the name and licence pages of the project. The date of death of each translator is checked first." },
  "english-wikisource": { name: "English Wikisource", url: "https://en.wikisource.org/wiki/Sacred_Books_of_the_East", licence: "Public domain books; transcription CC BY-SA 4.0", licence_url: "https://creativecommons.org/licenses/by-sa/4.0/", credit: "Transcription: contributors of English Wikisource, CC BY-SA 4.0", use: "store", note: "Proofread against the scan. It limits automated reading, so pages are fetched slowly and once." },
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

/** Verses per chapter as the loaded books count them. A book that comes out differently is refused. */
const SHAPES = {
  isha: [18], kena: [9, 5, 12, 9], katha: [[29, 25, 17], [15, 15, 19]], prashna: [16, 13, 12, 11, 7, 8], mundaka: [[9, 13], [10, 11], [10, 11]],
  chandogya: [[10, 14, 11, 5, 5, 8, 9, 8, 4, 11, 9, 5, 4], [4, 3, 2, 2, 2, 2, 2, 3, 8, 6, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 5, 4, 16], [4, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 9, 8, 4, 7, 7, 7, 6, 4], [8, 5, 8, 5, 3, 4, 4, 3, 3, 5, 2, 2, 2, 3, 6, 5, 9], [15, 9, 7, 2, 2, 2, 2, 2, 2, 10, 7, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4], [7, 4, 4, 7, 4, 5, 6, 7, 4, 3, 3, 3, 3, 3, 2, 2], [5, 2, 2, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2], [6, 9, 5, 3, 3, 5, 3, 5, 3, 4, 3, 5, 1, 1, 1]],
  yoga: [51, 55, 55, 34],
  brahma: [[32, 33, 44, 29], [36, 43, 52, 19], [27, 40, 64, 51], [19, 20, 15, 22]],
  ramayana: [77, 119, 76, 67, 66, 130],
} satisfies Record<string, Shape>
const NO_SANSKRIT = "Only in translation: no freely licensed Sanskrit text was found."

type Work = { title: string; sa?: string; in: Collection; gap: string; chapters?: Chapters }
const LATER = (from: string) => `No text yet. Planned from ${from}.`
const wiki = LATER("Sanskrit Wikisource")
const purana = (title: string, sa: string, gap = wiki): Work => ({ title, sa, in: "purana", gap })
const upanishad = (title: string, sa: string, gap = wiki, chapters?: Chapters): Work => ({ title, sa, in: "upanishad", gap, chapters })

export const WORKS: Record<string, Work> = {
  "bhagavad-gita": { title: "Bhagavad Gita", sa: "श्रीमद्भगवद्गीता", in: "itihasa", gap: "No free Hindi translation was found.", chapters: [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78] },
  "valmiki-ramayana": { title: "Ramayana of Valmiki", sa: "वाल्मीकिरामायणम्", in: "itihasa", gap: "Only in Griffith's verse translation, which leaves out the seventh book and some cantos. No freely licensed Sanskrit text was found.", chapters: SHAPES.ramayana },
  mahabharata: { title: "Mahabharata", sa: "महाभारतम्", in: "itihasa", gap: "No text yet. Planned from SARIT, with Ganguli's translation. The critical edition (BORI) may not be used." },
  rigveda: { title: "Rigveda", sa: "ऋग्वेदः", in: "veda", gap: LATER("Sanskrit Wikisource, with Griffith's translation") },
  yajurveda: { title: "Yajurveda", sa: "यजुर्वेदः", in: "veda", gap: `${wiki} Shukla and Krishna are separate texts and will be kept apart.` },
  samaveda: { title: "Samaveda", sa: "सामवेदः", in: "veda", gap: wiki },
  atharvaveda: { title: "Atharvaveda", sa: "अथर्ववेदः", in: "veda", gap: wiki },
  "isha-upanishad": upanishad("Isha Upanishad", "ईशोपनिषद्", NO_SANSKRIT, SHAPES.isha), "kena-upanishad": upanishad("Kena Upanishad", "केनोपनिषद्", NO_SANSKRIT, SHAPES.kena), "katha-upanishad": upanishad("Katha Upanishad", "कठोपनिषद्", NO_SANSKRIT, SHAPES.katha),
  "prashna-upanishad": upanishad("Prashna Upanishad", "प्रश्नोपनिषद्", NO_SANSKRIT, SHAPES.prashna), "mundaka-upanishad": upanishad("Mundaka Upanishad", "मुण्डकोपनिषद्", NO_SANSKRIT, SHAPES.mundaka), "mandukya-upanishad": upanishad("Mandukya Upanishad", "माण्डूक्योपनिषद्"),
  "taittiriya-upanishad": upanishad("Taittiriya Upanishad", "तैत्तिरीयोपनिषद्"), "aitareya-upanishad": upanishad("Aitareya Upanishad", "ऐतरेयोपनिषद्"), "chandogya-upanishad": upanishad("Chandogya Upanishad", "छान्दोग्योपनिषद्", NO_SANSKRIT, SHAPES.chandogya),
  "brihadaranyaka-upanishad": upanishad("Brihadaranyaka Upanishad", "बृहदारण्यकोपनिषद्"), "shvetashvatara-upanishad": upanishad("Shvetashvatara Upanishad", "श्वेताश्वतरोपनिषद्"),
  "minor-upanishads": upanishad("Minor Upanishads", "", "No text yet. Few have a translation that may be used."),
  "brahma-purana": purana("Brahma Purana", "ब्रह्मपुराणम्"), "padma-purana": purana("Padma Purana", "पद्मपुराणम्"), "vishnu-purana": purana("Vishnu Purana", "विष्णुपुराणम्"), "shiva-purana": purana("Shiva Purana", "शिवपुराणम्", `${wiki} Some lists of the eighteen name the Vayu Purana instead.`),
  "bhagavata-purana": purana("Bhagavata Purana", "श्रीमद्भागवतपुराणम्"), "narada-purana": purana("Narada Purana", "नारदपुराणम्"), "markandeya-purana": purana("Markandeya Purana", "मार्कण्डेयपुराणम्"), "agni-purana": purana("Agni Purana", "अग्निपुराणम्"),
  "bhavishya-purana": purana("Bhavishya Purana", "भविष्यपुराणम्"), "brahmavaivarta-purana": purana("Brahmavaivarta Purana", "ब्रह्मवैवर्तपुराणम्"), "linga-purana": purana("Linga Purana", "लिङ्गपुराणम्"), "varaha-purana": purana("Varaha Purana", "वराहपुराणम्"),
  "skanda-purana": purana("Skanda Purana", "स्कन्दपुराणम्"), "vamana-purana": purana("Vamana Purana", "वामनपुराणम्"), "kurma-purana": purana("Kurma Purana", "कूर्मपुराणम्"), "matsya-purana": purana("Matsya Purana", "मत्स्यपुराणम्"),
  "garuda-purana": purana("Garuda Purana", "गरुडपुराणम्"), "brahmanda-purana": purana("Brahmanda Purana", "ब्रह्माण्डपुराणम्"), "vayu-purana": purana("Vayu Purana", "वायुपुराणम्"), "devi-bhagavata-purana": purana("Devi Bhagavata Purana", "देवीभागवतपुराणम्"),
  upapuranas: purana("Other Upapuranas", "", "No text yet. Little of it is freely available."),
  "brahma-sutra": { title: "Brahma Sutras", sa: "ब्रह्मसूत्राणि", in: "vedanta", gap: "Shankara's commentary only up to the end of 2.2, and nothing yet of Madhva's. No Sanskrit text yet.", chapters: SHAPES.brahma },
  "nyaya-sutra": { title: "Nyaya Sutras", sa: "न्यायसूत्राणि", in: "darshana", gap: wiki }, "vaisheshika-sutra": { title: "Vaisheshika Sutras", sa: "वैशेषिकसूत्राणि", in: "darshana", gap: wiki },
  "samkhya-karika": { title: "Samkhya Karika", sa: "सांख्यकारिका", in: "darshana", gap: wiki }, "yoga-sutra": { title: "Yoga Sutras", sa: "योगसूत्राणि", in: "darshana", gap: "The commentary of Vyasa is not here.", chapters: SHAPES.yoga },
  "mimamsa-sutra": { title: "Mimamsa Sutras", sa: "मीमांसासूत्राणि", in: "darshana", gap: wiki },
  manusmriti: { title: "Manusmriti", sa: "मनुस्मृतिः", in: "dharma", gap: LATER("SARIT") }, "yajnavalkya-smriti": { title: "Yajnavalkya Smriti", sa: "याज्ञवल्क्यस्मृतिः", in: "dharma", gap: wiki },
  "shaiva-agamas": { title: "Shaiva Agamas and Tantras", in: "agama", gap: "No text yet. Most editions are protected; Muktabodha would have to give permission." },
  "vaishnava-agamas": { title: "Vaishnava Agamas (Pancharatra)", in: "agama", gap: "No text yet. Little of it is freely available." },
  "shakta-tantras": { title: "Shakta Tantras", in: "agama", gap: "No text yet. Planned: Mahanirvana Tantra in the translation of 1913." },
  stotras: { title: "Hymns (Stotras)", sa: "स्तोत्राणि", in: "stotra", gap: wiki },
}

/** For the book list: names and one line about each, no text. */
export const SCRIPTURES = Object.entries(WORKS).map(([slug, w]) => ({ slug, title: w.title, titleSa: w.sa ?? "", collection: w.in, about: ABOUT[slug] ?? "" }))

const gita = (file: string, sha256: string): SourceFile => ({ url: `https://raw.githubusercontent.com/gita/gita/c6fce39595445768876ddbb8d1268a9c935e1d2b/data/${file}`, sha256 })
const visvarupa = (file: string, sha256: string): SourceFile => ({ url: `https://raw.githubusercontent.com/HimanshuMohanty-Git24/visvarupa/a0a62dd2657f61f59b6e64c5d39ef5b5ccf6b1fd/${file}`, sha256 })
const archive = (item: string, file: string, sha256: string): SourceFile => ({ url: `https://archive.org/download/${item}/${encodeURIComponent(file)}`, sha256 })

const VERSES = gita("verse.json", "bb599e666e552bd65080f1f8da6d488f067237f64091ab265978861cf3fadec7")
const COMMENTS = gita("commentary.json", "0389c0ab7ebe7ec35da23f7661f135828534aaad9f6c6de25028542f54b2ea50")
const SWARUPANANDA = visvarupa("packs/bhagavad-gita/english/swarupananda-1909/bg.jsonl", "5edf0a6b7c7f379fb597f758ca9412d14093f455da505f265769f8e79e0d504b")
const SASTRI = archive("the-bhagavad-gita_1901", "The Bhagavad Gita-1901_djvu.xml", "99fbc9036467c1e62112ca3d5603947dc882bcf27606081b224fa31b98ade171")
const SASTRI_PAGES = archive("the-bhagavad-gita_1901", "The Bhagavad Gita-1901_page_numbers.json", "030e4e62b024d047730b4c1bd4b8dd66e0b025a55cfe168ad85ce528953fb804")

const gutenberg = (n: number, sha256: string): SourceFile => ({ url: `https://www.gutenberg.org/cache/epub/${n}/pg${n}.txt`, sha256, clean: gutenbergBook })
const wikisource = (revision: number, sha256: string): SourceFile => ({ url: `https://en.wikisource.org/w/api.php?action=parse&oldid=${revision}&prop=text&disablelimitreport=1&formatversion=2&format=json`, sha256, clean: wikisourcePage })

const PARAMANANDA = gutenberg(3283, "feb4f0709e9b75c618c1c73319dccaf9800c1a8abf1cca076f2553aec13b242e")
const JOHNSTON = gutenberg(2526, "2e209e3500502d7a677778cac5c3f2bf7fc0956cc0cbe1f1449510afaab456be")
const SHANKARA_SUTRAS = gutenberg(16295, "bce72754beafd88ddfa31b598fbd961d7595131280c0bc1f6290727bd9c00a89")
const RAMANUJA_SUTRAS = gutenberg(7297, "1c7557e3f7b931fb1b8d0366af58ea3d142392a06abe1a30a1e5c3933a26f9e2")
const GRIFFITH = gutenberg(24869, "cc39dbd9578a0bf2f2343debddc110057a4c23eadc3ffcad79f972722aca9c0d")
const MULLER = {
  mundaka: [wikisource(9500996, "07eb59f8f2ba19c24e985c4d77337b5b375ff0c6a19e3d5f74b29651933bf72b")], prashna: [wikisource(9500994, "89b6f89e0c14d5f98e95105f00e1dafa4557213635d02f488d7d9f2d1992c207")], katha: [wikisource(9500995, "44367320c25482280b89ab58ccce9d805d58865b02715bdceb403624aea6c292")], kena: [wikisource(11374414, "8a8390fc7263143af88c8ce2071153227a91b4d8668628920e61ca9fad1ce70d")], isha: [wikisource(10348698, "b97c18953ea3859137da5bd39b677fd0e366d91069c99bbbf420220a85ebc379")],
  chandogya: [wikisource(14723587, "0f7a12401807735d8d93a5833188776c0ff2be0794ec6b73461071bb7cb85157"), wikisource(14724283, "e8c5fb97d7d0c7c0b95c428812df121222c786c1ef445da3e9b44113a25eaff7"), wikisource(14723692, "359c88e2a10020483d6664bf09bef5eb9a5da0c0535efdaacd37e276df1674ec"), wikisource(14723734, "3422e8b572a2fce38f63d1a0911293acc01f0206d22b08d5a64b27d010e48af9"), wikisource(14724281, "d15b5e3af1bbbec2f7ce03cf28125f67d4bf690e588c5c6e94586ec1c1310234"), wikisource(14724224, "52b7bb829caf1186dc84f51906bceff6b012c7b993a50edeb2ea195200d0e14b"), wikisource(14724280, "cbf72bf9e2e1d5670a72ea19f80d0d9a65a105e5dc33fa5466d5551a03dd7691"), wikisource(14724273, "54d3ad83abf63f8f890d0ce13ec59fde041d42fb37be293aa76f7980151d6802")],
}
const yogaFile = (book: number, sha256: string) => visvarupa(`packs/yoga-sutras/corpus/ys/${book}.jsonl`, sha256)
const YOGA = [yogaFile(1, "d7e8a9df6a3423eb35f59347f4bb7497391cf747ce36884c522717a3fce3b03a"), yogaFile(2, "18cf7f94d22a0c3dc377a23df5dd2f5e79e44be34de24c1a8d5deaf4739e1f50"), yogaFile(3, "a7a20c0e80ddff1af4bae9486ec66bf1671dc7372e22a1167df3fe25e2cb6e27"), yogaFile(4, "c1156e51b5492a022ef9a5d4fab9957edf2de9ca1e821efc302c54badbf2e92d")]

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

const together = async (files: SourceFile[], read: ReadFile) => (await Promise.all(files.map(read))).join("\n")

/** Headings between the verses, and Müller's own essay after the Isha Upanishad. */
const MULLER_HEADING = /^(?:(?:\S+ ){1,2}(?:Khanda|Vallî|Question|Prapâthaka|Adhyâya|Mundaka)\.?|Footnotes|[A-ZÂÎÛÑ-]+-UPANISHAD\.|This Upanishad, though apparently simple.*)$/iu
/** In the third part of the Katha the book prints 18-20 for the verses 15-17. */
const kathaNumbers = (text: string) => [["18. He who has perceived that", 15], ["19. A wise man who has repeated", 16], ["20. And he who repeats this", 17]].reduce((t, [wrong, n]) => correct(t, `\n${wrong}`, `\n${n}.${String(wrong).slice(3)}`), text)
const muller = (name: keyof typeof MULLER, volume: string, year: string): Edition => ({
  work: `${name}-upanishad`, source: "english-wikisource", kind: "translation", language: "en", title: `The Upanishads, Sacred Books of the East ${volume}`, translator: "F. Max Müller", year, public: true,
  rights: `Public domain: published in ${year}, and the translator died in 1900. The transcription is CC BY-SA 4.0.`,
  numbering: "Müller spells Sanskrit names in his own way: g for j, k for ch.",
  files: MULLER[name],
  load: async (read) => {
    const text = await together(MULLER[name], read)
    return readNumbered(name === "katha" ? kathaNumbers(text) : text, { shape: SHAPES[name], heading: MULLER_HEADING })
  },
})

const paramananda = (name: "isha" | "kena" | "katha", heading: string, next: string | undefined, shape: Shape, place?: (verse: string) => string[]): Edition => ({
  work: `${name}-upanishad`, source: "project-gutenberg", kind: "commentary", language: "en", title: "The Upanishads, translated and commentated", author: "Swami Paramananda", year: "1919", public: true,
  rights: "Public domain: published in 1919, and the author died in 1940.",
  numbering: "Each piece holds his translation of the verse and his comment on it.",
  files: [PARAMANANDA],
  load: async (read) => {
    const { passages, warnings } = readNumbered(partOf(await read(PARAMANANDA), heading, next), { shape, mark: ROMAN_LINE, heading: /^(?:Part \w+|\w+-Upanishad|Peace.*|PEACE.*)$/ })
    return { passages: place ? passages.map((p) => ({ ...p, verses: p.verses.flatMap(place) })) : passages, warnings }
  },
})
/** He counts Müller's verses 1.3 and 1.4 of the Kena as one. */
const kenaPlace = (verse: string) => {
  const [part, n] = verse.split(".").map(Number)
  return part > 1 || n < 3 ? [verse] : n === 3 ? ["1.3", "1.4"] : [`1.${n + 1}`]
}

const SUTRA_HEADING = /^(?:(?:FIRST|SECOND|THIRD|FOURTH) (?:P[AÂ]DA|ADHY[AÂ]YA)\.?|Notes:|INDEX OF SANSKRIT WORDS)$/
/** The book goes from 2.2.31 to 2.2.33. */
const RAMANUJA: Options = { shape: SHAPES.brahma, gap: 1, heading: SUTRA_HEADING, skip: ["2.2.32"] }
const SHANKARA: Options = { shape: [[31, 32, 43, 28], [37, 45]], gap: 1, heading: SUTRA_HEADING }
const shankaraText = async (read: ReadFile) => correct(await read(SHANKARA_SUTRAS), "\nII. Or (the world", "\n11. Or (the world")
const byAddress = ({ passages }: SourceResult) => new Map(passages.map((p) => [p.address, p.content]))
const yogaText = async (read: ReadFile) => correct(correct(await read(JOHNSTON), "\n5 The darkness", "\n5. The darkness"), "\n34 By perfectly", "\n34. By perfectly")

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
      return readScannedGita(await read(SASTRI), Object.fromEntries(pages.map((p) => [p.leafNum, p.pageNumber])), translation, (WORKS["bhagavad-gita"].chapters as number[]).map((verses, i) => (i === 12 ? { verses, first: 2 } : { verses })))
    },
  },
  "isha-muller-en": muller("isha", "1", "1879"),
  "isha-paramananda-en": paramananda("isha", "Isa-Upanishad", "Katha-Upanishad", SHAPES.isha),
  "kena-muller-en": muller("kena", "1", "1879"),
  "kena-paramananda-en": paramananda("kena", "Kena-Upanishad", undefined, [8, 5, 12, 9], kenaPlace),
  "katha-muller-en": muller("katha", "15", "1884"),
  "katha-paramananda-en": paramananda("katha", "Katha-Upanishad", "Kena-Upanishad", [[29, 25, 17], [15, 15, 18]]),
  "prashna-muller-en": muller("prashna", "15", "1884"),
  "mundaka-muller-en": muller("mundaka", "15", "1884"),
  "chandogya-muller-en": muller("chandogya", "1", "1879"),
  "yoga-sanskrit": {
    work: "yoga-sutra", source: "sanskrit-wikisource", kind: "text", language: "sa", title: "Yoga Sutras, common text", public: true,
    rights: "Ancient text; the transcription is CC BY-SA 4.0, by contributors of Sanskrit Wikisource, taken from the copy in Viśvarūpa.",
    files: YOGA, load: async (read) => readDevanagari(await together(YOGA, read), "ys"),
  },
  "yoga-vivekananda-en": {
    work: "yoga-sutra", source: "visvarupa", kind: "translation", language: "en", title: "Raja Yoga", translator: "Swami Vivekananda", year: "1896", public: true,
    rights: "Public domain: published in 1896, and the translator died in 1902.",
    numbering: "Numbered as in the common text; he leaves out 4.16.",
    files: YOGA, load: async (read) => readTranslation(await together(YOGA, read), "ys"),
  },
  "yoga-johnston-en": {
    work: "yoga-sutra", source: "project-gutenberg", kind: "commentary", language: "en", title: "The Yoga Sutras of Patanjali: The Book of the Spiritual Man", author: "Charles Johnston", year: "1912", public: true,
    rights: "Public domain: published in 1912, and the author died in 1931.",
    numbering: "Each piece holds his translation of the sutra and his comment on it.",
    files: [JOHNSTON], load: async (read) => readNumbered(await yogaText(read), { shape: SHAPES.yoga, gap: 1, heading: /^(?:INTRODUCTION TO )?BOOK [IV]+$/ }),
  },
  "brahma-sutra-thibaut-en": {
    work: "brahma-sutra", source: "project-gutenberg", kind: "translation", language: "en", title: "The Vedanta Sutras, Sacred Books of the East 48", translator: "George Thibaut", year: "1904", public: true,
    rights: "Public domain: published in 1904, and the translator died in 1914.",
    numbering: "Counted and translated as Ramanuja reads the sutras. Shankara counts some of them differently.",
    files: [RAMANUJA_SUTRAS], load: async (read) => readNumbered(await read(RAMANUJA_SUTRAS), { ...RAMANUJA, firstParagraph: true }),
  },
  "brahma-sutra-shankara-en": {
    work: "brahma-sutra", source: "project-gutenberg", kind: "commentary", language: "en", title: "The Vedanta Sutras with the commentary by Sankaracarya, part 1", school: "advaita", author: "Shankara", translator: "George Thibaut", year: "1890", public: true,
    rights: "Public domain: published in 1890, and the translator died in 1914.",
    numbering: "Covers 1.1 to 2.2 and keeps Shankara's own numbers. Each piece stands with the sutra that has the same words in Ramanuja's count, or with the one before it where he has none.",
    files: [SHANKARA_SUTRAS, RAMANUJA_SUTRAS],
    load: async (read) => {
      const text = await shankaraText(read)
      return alignSutras(readNumbered(text, SHANKARA).passages, byAddress(readNumbered(text, { ...SHANKARA, firstParagraph: true })), byAddress(readNumbered(await read(RAMANUJA_SUTRAS), { ...RAMANUJA, firstParagraph: true })))
    },
  },
  "brahma-sutra-ramanuja-en": {
    work: "brahma-sutra", source: "project-gutenberg", kind: "commentary", language: "en", title: "The Vedanta Sutras with the commentary by Ramanuja", school: "vishishtadvaita", author: "Ramanuja", translator: "George Thibaut", year: "1904", public: true,
    rights: "Public domain: published in 1904, and the translator died in 1914.",
    numbering: "Ramanuja's own numbers; the book has no 2.2.32.",
    files: [RAMANUJA_SUTRAS], load: async (read) => readNumbered(await read(RAMANUJA_SUTRAS), RAMANUJA),
  },
  "ramayana-griffith-en": {
    work: "valmiki-ramayana", source: "project-gutenberg", kind: "translation", language: "en", title: "The Rámáyan of Válmíki, translated into English verse", translator: "Ralph T. H. Griffith", year: "1870-1874", public: true,
    rights: "Public domain: published from 1870 to 1874, and the translator died in 1906.",
    numbering: "Counted by book and canto, for example 2.40. Six of the seven books; some cantos are left out by the translator.",
    files: [GRIFFITH], load: async (read) => readCantos(await read(GRIFFITH), SHAPES.ramayana),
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
