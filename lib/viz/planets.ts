import type { PlanetId } from "@/lib/astro/constants"

/**
 * One colour and a short plain meaning per graha, used by every chart.
 * Nine colours cannot all be told apart by every reader, so a planet is always drawn
 * with its name or two-letter abbreviation as well, never by colour alone.
 */
export const PLANET_COLORS: Record<PlanetId, string> = {
  Sun: "#C25E00",
  Moon: "#2563EB",
  Mars: "#DC2626",
  Mercury: "#059669",
  Jupiter: "#7C3AED",
  Venus: "#DB2777",
  Saturn: "#475569",
  Rahu: "#0E7490",
  Ketu: "#78350F",
}

export const PLANET_MEANING: Record<PlanetId, string> = {
  Sun: "Self, vitality, authority",
  Moon: "Mind, emotions, mother",
  Mars: "Energy, courage, drive",
  Mercury: "Intellect, speech, trade",
  Jupiter: "Wisdom, growth, children",
  Venus: "Love, comfort, art",
  Saturn: "Discipline, work, patience",
  Rahu: "Ambition, the unfamiliar",
  Ketu: "Detachment, insight",
}

/** Name and what it governs; index 0 = house 1. */
export const HOUSES: { name: string; governs: string }[] = [
  { name: "Lagna", governs: "self, body, personality" },
  { name: "Dhana", governs: "wealth, family, speech" },
  { name: "Sahaja", governs: "siblings, courage, communication" },
  { name: "Sukha", governs: "mother, home, property, comforts" },
  { name: "Putra", governs: "children, intelligence, creativity" },
  { name: "Ripu", governs: "health, enemies, service, debts" },
  { name: "Kalatra", governs: "marriage, partnerships" },
  { name: "Ayu", governs: "longevity, transformation, hidden matters" },
  { name: "Bhagya", governs: "fortune, father, dharma, teachers" },
  { name: "Karma", governs: "career, status, actions" },
  { name: "Labha", governs: "gains, income, friends, aspirations" },
  { name: "Vyaya", governs: "losses, expenses, foreign lands, moksha" },
]

/** Colour at an opacity, as #RRGGBBAA. */
export const tint = (hex: string, alpha: number) =>
  `${hex}${Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, "0")}`

export const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`
}

/** "Sun, Moon and Mars" */
export const listOf = (xs: readonly (string | number)[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)
