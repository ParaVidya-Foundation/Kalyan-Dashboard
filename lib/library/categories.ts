/** The subjects of the library. Apart from types.ts, so that the info tips on every tool page don't load the validation library. */
export const CATEGORIES = [
  { id: "foundations", label: "Foundations", desc: "What Jyotisha is, its branches and basic units" },
  { id: "grahas", label: "Planets (Grahas)", desc: "The nine grahas and their natures" },
  { id: "rashis", label: "Signs (Rashis)", desc: "The twelve signs of the sidereal zodiac" },
  { id: "bhavas", label: "Houses (Bhavas)", desc: "The twelve houses and their groupings" },
  { id: "nakshatras", label: "Nakshatras", desc: "The 27 lunar mansions and their padas" },
  { id: "dignity", label: "Dignity & Relationships", desc: "Exaltation, own sign, friendship" },
  { id: "aspects", label: "Aspects (Drishti)", desc: "How grahas and signs look at each other" },
  { id: "karakas", label: "Karakas", desc: "Significators: natural, house and Jaimini" },
  { id: "vargas", label: "Vargas & Divisional Charts", desc: "D1 to D60 and their groupings" },
  { id: "strength", label: "Strength (Bala)", desc: "Shadbala, Ashtakavarga, avasthas" },
  { id: "yogas", label: "Yogas", desc: "Planetary combinations" },
  { id: "doshas", label: "Doshas", desc: "Afflictions and their traditional cancellations" },
  { id: "dashas", label: "Dashas", desc: "Planetary period systems" },
  { id: "panchang", label: "Panchang", desc: "The five limbs of the day" },
  { id: "muhurta", label: "Muhurta", desc: "Choosing auspicious times" },
  { id: "matching", label: "Matching", desc: "Marriage compatibility" },
  { id: "prediction", label: "Predictive Techniques", desc: "Transits, annual charts and timing" },
  { id: "tajika", label: "Tajika & Annual Charts", desc: "The solar-return chart, its yogas and sahams" },
  { id: "prashna", label: "Prashna", desc: "Horary astrology" },
  { id: "jaimini", label: "Jaimini", desc: "Jaimini Sutra techniques" },
  { id: "kp", label: "KP System", desc: "Krishnamurti Paddhati: sub lords and significators" },
  { id: "remedies", label: "Remedies (Upaya)", desc: "Traditional remedies and how to view them" },
  { id: "texts", label: "Classical Texts", desc: "The books the tradition rests on" },
  { id: "sanskrit", label: "Sanskrit Terms", desc: "Recurring Sanskrit vocabulary" },
] as const

export type CategoryId = (typeof CATEGORIES)[number]["id"]
