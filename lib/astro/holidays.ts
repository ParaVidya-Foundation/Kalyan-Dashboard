/**
 * Public holidays of India. The three national holidays have fixed dates. The others are the holidays of central
 * government offices in Delhi, taken from the yearly order of the Department of Personnel and Training (DoPT), not
 * calculated: 2027 from the order of 16 July 2026 (F.No. 12/2/2023-JCA). A year without an entry shows the national
 * holidays only. States add and change holidays of their own.
 */
export interface Holiday {
  id: string
  name: string
  date: string
  national: boolean
  /** The day may still change with the sighting of the moon. */
  moon: boolean
}
const NATIONAL: [string, string, string][] = [
  ["republic-day", "Republic Day", "01-26"],
  ["independence-day", "Independence Day", "08-15"],
  ["gandhi-jayanti", "Gandhi Jayanti", "10-02"],
]
/** id, name, date, depends on the moon being seen. */
const GAZETTED: Record<string, [string, string, string, true?][]> = {
  // The remaining holiday when this was written; its date is fixed.
  "2026": [["christmas", "Christmas", "12-25"]],
  "2027": [
    ["id-ul-fitr", "Id-ul-Fitr", "03-10", true], ["holi", "Holi", "03-23"], ["good-friday", "Good Friday", "03-26"], ["rama-navami", "Rama Navami", "04-15"], ["mahavir-jayanti", "Mahavir Jayanti", "04-19"],
    ["id-ul-zuha", "Id-ul-Zuha (Bakrid)", "05-17", true], ["buddha-purnima", "Buddha Purnima", "05-20"], ["muharram", "Muharram", "06-16", true], ["milad-un-nabi", "Milad-un-Nabi", "08-15", true],
    ["janmashtami", "Krishna Janmashtami", "08-25"], ["dussehra", "Dussehra", "10-09"], ["diwali", "Diwali", "10-29"], ["guru-nanak-jayanti", "Guru Nanak Jayanti", "11-14"], ["christmas", "Christmas", "12-25"],
  ],
}
export function holidaysOn(date: string): Holiday[] {
  const [year, day] = [date.slice(0, 4), date.slice(5)]
  return [
    ...NATIONAL.filter((h) => h[2] === day).map(([id, name]) => ({ id, name, date, national: true, moon: false })),
    ...(GAZETTED[year] ?? []).filter((h) => h[2] === day).map(([id, name, , moon]) => ({ id, name, date, national: false, moon: !!moon })),
  ]
}
