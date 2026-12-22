/**
 * The learning path: 16 stages in order. The material is entries of the Astrology Library; every stage
 * ends with a short test (lib/server/education/questions.ts). Stage ids are stored with people's
 * results, so an id never changes. Progress is worked out here from what the database holds.
 */
export type Section = { id: "foundation" | "analysis" | "mastery"; label: string; subtitle: string }
export type Stage = { id: string; step: number; section: Section["id"]; title: string; description: string; lessons: string[] }

export const SECTIONS: Section[] = [
  { id: "foundation", label: "Foundation", subtitle: "Build the Astrological Base" },
  { id: "analysis", label: "Analysis", subtitle: "Read the Chart Correctly" },
  { id: "mastery", label: "Mastery", subtitle: "Predict, Guide & Heal" },
]
const S = (section: Section["id"], id: string, title: string, description: string, lessons: string[]) => ({ section, id, title, description, lessons })
export const STAGES: Stage[] = [
  S("foundation", "vedic-astrology", "What is Vedic Astrology", "Jyotish as Vedanga, karma, destiny, time cycles & cosmic order.", ["jyotisha", "vedanga-jyotisha", "skandha", "hora-shastra"]),
  S("foundation", "signs", "Zodiac Signs (Rashi)", "12 Rashis, elements, modalities & behavioral archetypes.", ["zodiac", "sidereal-zodiac", "rashi", "chara-rashi", "sthira-rashi", "dvisvabhava-rashi"]),
  S("foundation", "planets", "Planets (Grahas)", "Sun to Saturn, Rahu–Ketu, significations & relationships.", ["graha", "navagraha", "chaya-graha", "karaka", "naisargika-maitri", "shubha-papa"]),
  S("foundation", "houses", "Houses (Bhavas)", "12 houses, Dharma–Artha–Kama–Moksha framework.", ["bhava", "kendra", "trikona", "dusthana", "upachaya", "maraka"]),
  S("foundation", "birth-chart", "Birth Chart Creation", "Lagna calculation, Moon chart & chart structure.", ["kundali", "lagna", "chandra-lagna", "ayanamsa"]),
  S("analysis", "strengths", "Planetary Strengths (Shadbala)", "True planetary power evaluation.", ["dignity", "uchcha", "neecha", "shadbala", "sthana-bala", "dig-bala"]),
  S("analysis", "aspects", "Aspects & Conjunctions", "Drishti logic & planetary interactions.", ["drishti", "graha-drishti", "rashi-drishti", "yuti", "asta"]),
  S("analysis", "yogas", "Yogas & Doshas", "Raj Yoga, Dhana Yoga, Manglik & Kaal Sarp.", ["yoga", "raja-yoga", "dhana-yoga", "pancha-mahapurusha-yoga", "mangal-dosha", "kaal-sarp-dosha"]),
  S("analysis", "vargas", "Divisional Charts (Vargas)", "D1–D60, Navamsa & purpose-based charts.", ["varga", "shodashavarga", "amsha", "vargottama"]),
  S("analysis", "nakshatras", "Nakshatra System", "27 Nakshatras, Pada logic & karmic layers.", ["nakshatra", "pada", "abhijit", "gana", "tarabala"]),
  S("mastery", "dashas", "Dasha Systems", "Vimshottari Dasha & predictive timing.", ["dasha", "vimshottari-dasha", "mahadasha", "antardasha", "yogini-dasha"]),
  S("mastery", "transits", "Gochar (Transits)", "Saturn, Jupiter & Rahu–Ketu transits.", ["gochara", "sade-sati", "vakri", "ashtakavarga"]),
  S("mastery", "timing", "Timing of Events", "Marriage, career, health & life events.", ["muhurta", "panchang", "varshaphala", "prashna", "dasha-sandhi"]),
  S("mastery", "remedies", "Remedial Astrology", "Mantra, gemstones, donations & yantras.", ["upaya", "functional-nature", "pitra-dosha"]),
  S("mastery", "ethics", "Ethics & Counseling", "Responsible predictions & guidance.", ["prashna-marga", "neecha-bhanga", "ashtakoota"]),
  S("mastery", "becoming-a-jyotishi", "Becoming a Jyotishi", "Practice, intuition & lifelong learning.", ["bphs", "brihat-jataka", "phaladeepika", "saravali", "jaimini-sutras"]),
].map((s, i) => ({ ...s, step: i + 1 }))

export const PATH_HREF = "/education/test"
export const stageHref = (id: string) => `/education/test/Roadmap/${id}`
export const stageById = (id: string) => STAGES.find((s) => s.id === id)
/** Right answers needed, of the questions in one test. */
export const QUESTIONS = 6
export const PASS = 4

export type Attempt = { id: string; stage: string; score: number; max: number; pass: number; at: string }
export type Saved = { lessons: { stage: string; lesson: string }[]; attempts: Attempt[]; days: string[] }
export type StageState = "completed" | "in-progress" | "available" | "locked"
export type StageProgress = Stage & { state: StageState; read: string[]; attempts: Attempt[]; best: Attempt | null; passed: boolean }
export type Progress = {
  stages: StageProgress[]; percent: number; completed: number; inProgress: number; locked: number
  tests: number; average: number | null; best: number | null; streak: number; next: StageProgress | null
}
export const percentOf = (a: { score: number; max: number }) => Math.round((a.score / a.max) * 100)
export const passedTest = (a: Attempt) => a.score >= a.pass

/**
 * A stage opens once the test before it is passed, and is complete when all its material is read and its
 * test is passed. `days` are the days with something saved, newest first, in the person's own timezone.
 */
export function progressOf(saved: Saved, today: string): Progress {
  let open = true
  const stages = STAGES.map((s): StageProgress => {
    const read = s.lessons.filter((l) => saved.lessons.some((x) => x.stage === s.id && x.lesson === l))
    const attempts = saved.attempts.filter((a) => a.stage === s.id)
    const best = attempts.reduce<Attempt | null>((b, a) => (!b || a.score / a.max > b.score / b.max ? a : b), null)
    const passed = attempts.some(passedTest)
    const state: StageState = passed && read.length === s.lessons.length ? "completed" : read.length || attempts.length ? "in-progress" : open ? "available" : "locked"
    open = passed
    return { ...s, state, read, attempts, best, passed }
  })
  const units = stages.reduce((n, s) => n + s.lessons.length + 1, 0), done = stages.reduce((n, s) => n + s.read.length + Number(s.passed), 0)
  const scores = saved.attempts.filter((a) => stageById(a.stage)).map(percentOf)
  const count = (state: StageState) => stages.filter((s) => s.state === state).length
  return {
    stages, percent: done === units ? 100 : Math.min(99, Math.round((done / units) * 100)), completed: count("completed"), inProgress: count("in-progress"), locked: count("locked"),
    tests: scores.length, average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, best: scores.length ? Math.max(...scores) : null,
    streak: streakOf(saved.days, today), next: stages.find((s) => s.state !== "completed" && s.state !== "locked") ?? null,
  }
}

/** Days in a row with something learned, up to today, or yesterday when today has nothing yet. */
export function streakOf(days: string[], today: string): number {
  const known = new Set(days), at = new Date(`${today}T00:00:00Z`)
  const back = () => at.setUTCDate(at.getUTCDate() - 1)
  if (!known.has(at.toISOString().slice(0, 10))) back()
  let n = 0
  for (; known.has(at.toISOString().slice(0, 10)); back()) n++
  return n
}
