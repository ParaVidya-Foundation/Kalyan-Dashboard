/** What the library is organised by. A book can have several. Adding one here is all it takes. */
export const SUBJECTS = {
  "vedic-astrology": "Vedic astrology",
  predictions: "Predictions and timing",
  numerology: "Numerology and Lo Shu",
  gemstones: "Gemstones",
  remedies: "Remedies",
  health: "Health (traditional)",
  career: "Career and wealth",
  spirituality: "Spirituality",
  vastu: "Vastu",
} as const
export type Subject = keyof typeof SUBJECTS
export const SUBJECT_IDS = Object.keys(SUBJECTS) as [Subject, ...Subject[]]
export const subjectName = (id: string) => SUBJECTS[id as Subject] ?? id

const HEALTH = /\b(?:health|disease|illness|sick(?:ness)?|medicin|cure|treat(?:ment)?|heal(?:ing|ed)?\b|pregnan|surger|doctor|diabet|cancer|pain|fever|herb|ayurved|dosha|vata|pitta|kapha|longevity|death|rog[ai]?\b)|रोग|बीमार|स्वास्थ्य|दवा|इलाज|आयु/i
/** Does an answer need the note that traditional texts are not medical advice? */
export const isHealth = (question: string) => HEALTH.test(question)
export const HEALTH_NOTE = "*This is what traditional books say, not medical advice. For a health concern, please see a doctor.*"
export const HEALTH_NOTE_HI = "*यह पारंपरिक पुस्तकों का कथन है, चिकित्सा सलाह नहीं। स्वास्थ्य संबंधी समस्या के लिए कृपया डॉक्टर से मिलें।*"
