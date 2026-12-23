import type { Confidence, EventResult, Notice, Reason, TestId } from "@/lib/astro/rectification/engine"
import type { MethodId } from "@/lib/astro/rectification/rules"

/** Every fixed text of the results, in one place. Translated where it is shown. */
export const METHOD_TEXT: Record<MethodId, { name: string; about: string }> = {
  parashari: { name: "Parashari", about: "Houses from the Lagna, Vimshottari Dasha, the divisional chart of each event, and Saturn and Jupiter in transit." },
  kp: { name: "KP", about: "Krishnamurti ayanamsa, Placidus cusps, star and sub-lords, and the Dasha lords as significators." },
  jaimini: { name: "Jaimini", about: "Chara Dasha and Chara Karakas with sign aspects. Changes slowly, so it can only tell wide ranges apart." },
}
export const CONFIDENCE_TEXT: Record<Confidence, { label: string; title: string; about: string }> = {
  inconclusive: { label: "Inconclusive", title: "No single time stands out", about: "The events don't separate the possible times reliably. Treat the ranges below as open possibilities, not as an answer." },
  weak: { label: "Weak support", title: "One range fits a little better", about: "This range fits better than most, but the evidence is thin. Don't rely on it without more events or a record." },
  moderate: { label: "Moderate support", title: "One range fits better", about: "Several kinds of events agree on this range, and it stays ahead when events are left out. It is still not proof." },
  good: { label: "Good support", title: "One range fits clearly better", about: "Many well-dated events agree on this range, and it hardly moves when events are left out. It is still not proof." },
}
export const REASON_TEXT: Record<Reason, string> = {
  "few-events": "More dated events would help.",
  "few-areas": "The events come from too few areas of life.",
  "no-difference": "Every time in the range fits equally well.",
  "like-random": "Random dates fit about as well as the real ones.",
  unstable: "The leading range changes when an event is left out or a date shifts.",
  "few-exact": "More events with an exact day would help.",
  "wide-window": "The leading range is still wide.",
  "methods-differ": "The methods point to different times.",
}
export const NOTICE_TEXT: Record<Notice["code"], string> = {
  "historical-india-time": "Clocks in India differed by city and changed during the war years before 1945. If you know which time was used, enter it under “Clock used at birth”.",
  "polar-latitude": "So far north or south, the Lagna moves unevenly. Read the result with care.",
  "clock-change": "The clocks changed during this range. This was taken into account.",
  "ambiguous-time": "This clock time happened twice that day. The first one was used.",
  "missing-time": "This clock time was skipped that day when the clocks changed. The next valid time was used.",
  "no-kp": "KP can't be used at this latitude, because Placidus houses don't exist there.",
  "no-events-for": "{method} has no rule for the events you entered.",
}
export const TEST_TEXT: Record<TestId, string> = {
  mahadasha: "Mahadasha", antardasha: "Antardasha", pratyantardasha: "Pratyantardasha", varga: "Divisional chart", transit: "Saturn and Jupiter in transit", cusp: "Cusp sub-lord",
  "chara-mahadasha": "Chara Dasha", "chara-antardasha": "Chara Antardasha",
}
export const VERDICT_TEXT: Record<EventResult["verdict"], string> = { supports: "Supports", neutral: "Neutral", conflicts: "Conflicts" }
