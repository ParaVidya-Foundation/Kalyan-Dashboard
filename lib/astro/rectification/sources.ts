/** What was read for the rules (docs/birth-time-rectification.md). Titles stay in their own language. */
export type SourceId = "bphs-7" | "bphs-11" | "bphs-3" | "rao" | "double-transit" | "kp-events" | "stellium"
export const SOURCES: Record<SourceId, { title: string; url: string | null }> = {
  "bphs-7": { title: "Brihat Parashara Hora Shastra, chapter 7 (what each divisional chart shows)", url: "https://enjoylearningsanskrit.com/scriptures/parashara/chapter-7/verse-1" },
  "bphs-11": { title: "Brihat Parashara Hora Shastra, chapter 11 (what each house shows)", url: "https://archive.org/stream/ParasharaHoraSastra/BrihatParasharaHoraSastraVedicAstrologyEbook_djvu.txt" },
  "bphs-3": { title: "Brihat Parashara Hora Shastra 3.71–74 (Pranapada)", url: "https://enjoylearningsanskrit.com/scriptures/parashara/chapter-3/verse-72/" },
  "double-transit": { title: "OnlineJyotish: Saturn and Jupiter together on a house or its lord", url: "https://www.onlinejyotish.com/free-astrology/astrology-lessons/marriage-timing.php" },
  "kp-events": { title: "Astrogle: KP houses and cusp sub-lords for marriage, children and separation", url: "https://www.astrogle.com/astrology/marriage-married-life-children-and-divorce.html" },
  rao: { title: "K.N. Rao, Predicting through Jaimini's Chara Dasha (Dasha calculation)", url: null },
  stellium: { title: "Computational Birth-Time Rectification: An Empirical Study (63 people, timing methods at chance level)", url: "https://stellium.readthedocs.io/en/stable/development/specs/rectification/RECTIFICATION_REPORT.html" },
}
