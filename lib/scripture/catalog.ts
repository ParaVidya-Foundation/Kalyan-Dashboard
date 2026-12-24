/** Names used by the scripture pages and by the server. Works, sources and editions: lib/server/scripture/catalog.ts. */

export const COLLECTIONS = {
  veda: "Vedas", upanishad: "Upanishads", itihasa: "Epics and the Gita", purana: "Puranas", vedanta: "Brahma Sutras",
  darshana: "Schools of philosophy", dharma: "Dharma texts", agama: "Agamas and Tantras", stotra: "Hymns",
} as const
export type Collection = keyof typeof COLLECTIONS

export const SCHOOLS = {
  advaita: "Advaita Vedanta", vishishtadvaita: "Vishishtadvaita Vedanta", dvaita: "Dvaita Vedanta", shuddhadvaita: "Shuddhadvaita Vedanta",
  "kashmir-shaiva": "Kashmir Shaivism", shakta: "Shakta",
} as const
export type School = keyof typeof SCHOOLS
export const SCHOOL_IDS = Object.keys(SCHOOLS) as School[]
export const isSchool = (id: string | null | undefined): id is School => !!id && Object.hasOwn(SCHOOLS, id)

/** How people name a school or its teacher. A claim about one needs a quotation from that school. */
export const SCHOOL_NAMES: Record<School, RegExp> = {
  advaita: /\b(?<!vishisht[aā]?|vi[śs]i[ṣs][ṭt][aā]?|shuddh[aā]?|[śs]uddh[aā]?)advait\w*|\b[sś](?:h|ha)?[aā][nṅm]k[aā]r[aā]\w*|शंकर|शङ्कर|(?<!विशिष्ट|विशिष्टा|शुद्धा)अद्वैत/iu,
  vishishtadvaita: /\bvi[sś]h?i[sṣ]h?[tṭ][aā]dvait\w*|\br[aā]m[aā]nuj\w*|रामानुज|विशिष्टाद्वैत/iu,
  dvaita: /(?<![\p{L}])dvait\w*|\bma[dḍ]h[vw][aā]\w*|मध्वाचार्य|मध्व(?![\p{L}])|(?<![\p{L}\p{M}])द्वैत/iu,
  shuddhadvaita: /\b[sś]h?uddh[aā]dvait\w*|\bvallabh\w*|वल्लभ|शुद्धाद्वैत/iu,
  "kashmir-shaiva": /\babhinavagupt\w*|\bkashmir\w* shaiv\w*|अभिनवगुप्त/iu,
  shakta: /\bsh?[aā]kta\b|शाक्त/iu,
}

/** Schools named in a text. */
export const schoolsIn = (text: string): School[] => SCHOOL_IDS.filter((id) => SCHOOL_NAMES[id].test(text))

export const KINDS = { text: "Original scripture", translation: "Translation", commentary: "Traditional commentary" } as const
export const LANGUAGES = { sa: "Sanskrit", en: "English", hi: "Hindi" } as const
