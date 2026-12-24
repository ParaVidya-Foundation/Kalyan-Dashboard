/** The reports a person can make. Client-safe. */
export const REPORT_KINDS = ["full", "career", "wealth", "health", "marriage", "gemstone", "numerology", "loshu", "dasha", "transits", "yearly", "yogas", "match"] as const
export type ReportKind = (typeof REPORT_KINDS)[number]
export const isReportKind = (x: unknown): x is ReportKind => REPORT_KINDS.includes(x as ReportKind)
/** Raised whenever the wording or the rules of the reports change. */
export const REPORTS_VERSION = "1.1"

export type ReportInfo = { id: ReportKind; name: string; summary: string; includes: string[] }
export const REPORTS: ReportInfo[] = [
  { id: "full", name: "Full Astrology Report", summary: "Your whole chart in one book: planets, houses, strengths, periods and every area of life.", includes: ["All chapters combined", "16 divisional charts", "120 years of periods"] },
  { id: "career", name: "Career Report", summary: "The 10th house, the career chart and the periods that support work.", includes: ["10th house and D10", "Fields of work", "Supportive periods"] },
  { id: "wealth", name: "Wealth Report", summary: "Savings, income and spending, with the yogas and periods tied to money.", includes: ["2nd, 11th and 12th houses", "Dhana yogas", "Money periods"] },
  { id: "health", name: "Health Report", summary: "Constitution and the parts of the body tradition ties to your chart.", includes: ["Constitution", "Body areas", "Not medical advice"] },
  { id: "marriage", name: "Marriage Report", summary: "The 7th house, Venus, the Navamsa and the periods tied to marriage.", includes: ["7th house and D9", "Manglik check", "Supportive periods"] },
  { id: "gemstone", name: "Gemstone Report", summary: "The stones of your chart, how they are worn, and which to be careful with.", includes: ["Life, merit and fortune stones", "How to wear them", "Cautions"] },
  { id: "numerology", name: "Numerology Report", summary: "Your birth and life-path numbers, read for each part of life.", includes: ["Driver and Conductor", "Five areas of life", "Practical advice"] },
  { id: "loshu", name: "Lo Shu Grid Report", summary: "Your number grid: what is present, missing and repeated.", includes: ["Your grid", "Eight lines", "Missing numbers"] },
  { id: "dasha", name: "Dasha Report", summary: "Your planetary periods over 120 years, with what tradition says of each.", includes: ["Vimshottari in full", "Yogini and Chara", "Period readings"] },
  { id: "transits", name: "Sade Sati and Transits Report", summary: "Where the planets stand now, and Saturn's passage over your Moon.", includes: ["Current transits", "Sade Sati dates", "Next sign changes"] },
  { id: "yearly", name: "Yearly Report (Varshphal)", summary: "The chart of your solar return, with Muntha and the periods of the year.", includes: ["Solar return chart", "Muntha", "Mudda dasha"] },
  { id: "yogas", name: "Yogas and Doshas Report", summary: "The combinations found in your chart, with the rule behind each one.", includes: ["Yogas found", "Manglik and Kaal Sarp", "Rules and sources"] },
  { id: "match", name: "Match Making Report", summary: "Two charts compared for marriage: 36 points, doshas and what balances them.", includes: ["36-point score", "Dosha exceptions", "Both charts"] },
]
export const reportInfo = (id: ReportKind) => REPORTS.find((r) => r.id === id)!

/** Some of the 36 points depend on who is the man. The same order as on the Match Making page. */
export const isTurned = (first: { gender: string }, second: { gender: string }) => first.gender === "female" && second.gender === "male"
