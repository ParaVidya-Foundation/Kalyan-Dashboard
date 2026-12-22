/**
 * The Lo Shu calculation. Plain arithmetic on a date of birth: no interpretation, no text, no clock except
 * the one handed to `parseBirthDate`. The same date and method always give the same result.
 * Rules and their sources: docs/lo-shu.md.
 */

export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export type Digit = (typeof DIGITS)[number]
export const isDigit = (n: number): n is Digit => Number.isInteger(n) && n >= 1 && n <= 9

/** The traditional square, top row first. Every row, column and diagonal adds up to 15. */
export const SQUARE: readonly Digit[] = [4, 9, 2, 3, 5, 7, 8, 1, 6]

export const EARLIEST = "1800-01-01"

/** What a method puts in the grid besides the non-zero digits of the date. */
export const EXTRAS = ["driver", "conductor"] as const
export type Extra = (typeof EXTRAS)[number]
export type MethodRules = { id: string; version: number; adds: readonly Extra[] }

export class LoShuInputError extends Error {}

/** Checks a date written YYYY-MM-DD: a real calendar day, not before 1800 and not in the future. `today` is the reader's own day. */
export function parseBirthDate(value: unknown, today: string): string {
  if (typeof value !== "string" || !value.trim()) throw new LoShuInputError("Please enter your date of birth.")
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) throw new LoShuInputError("Please enter the full date: day, month and year.")
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]
  if (!days || d < 1 || d > days) throw new LoShuInputError("This day isn't in the calendar. Please check the day and month.")
  if (value < EARLIEST) throw new LoShuInputError("Please enter a year from 1800 onwards.")
  if (value > today) throw new LoShuInputError("This date is in the future. Please check the year.")
  return value
}

/** One number reduced to a single digit, with every line of the working. */
export type Reduction = { digits: number[]; compound: number; steps: { terms: number[]; sum: number }[]; result: Digit }

export function reduce(digits: number[]): Reduction {
  const steps: Reduction["steps"] = []
  let terms = digits
  let sum = terms.reduce((a, b) => a + b, 0)
  steps.push({ terms, sum })
  const compound = sum
  while (sum > 9) {
    terms = String(sum).split("").map(Number)
    sum = terms.reduce((a, b) => a + b, 0)
    steps.push({ terms, sum })
  }
  if (!isDigit(sum)) throw new LoShuInputError("This number can't be reduced.")
  return { digits, compound, steps, result: sum }
}

export type PlaneDefinition = { id: string; numbers: readonly [Digit, Digit, Digit] }
export type PlaneResult = { id: string; numbers: readonly [Digit, Digit, Digit]; present: Digit[]; missing: Digit[]; complete: boolean }

export type LoShuResult = {
  /** YYYY-MM-DD */
  date: string
  method: { id: string; version: number; adds: readonly Extra[] }
  /** All eight digits as DDMMYYYY, zeros included. */
  digits: number[]
  zeros: number
  /** Every number placed in the grid, in order, with where it came from. */
  placed: { digit: Digit; from: "date" | Extra }[]
  counts: Record<Digit, number>
  present: Digit[]
  missing: Digit[]
  repeated: Digit[]
  driver: Reduction & { day: number }
  conductor: Reduction
  planes: PlaneResult[]
}

export function calculateLoShu(date: string, method: MethodRules, planes: readonly PlaneDefinition[]): LoShuResult {
  const [y, m, d] = date.split("-")
  const digits = `${d}${m}${y}`.split("").map(Number)
  const day = Number(d)
  const driver = { ...reduce(String(day).split("").map(Number)), day }
  const conductor = reduce(digits)

  const placed: LoShuResult["placed"] = digits.filter(isDigit).map((digit) => ({ digit, from: "date" }))
  for (const extra of EXTRAS) if (method.adds.includes(extra)) placed.push({ digit: (extra === "driver" ? driver : conductor).result, from: extra })

  const counts = Object.fromEntries(DIGITS.map((n) => [n, 0])) as Record<Digit, number>
  for (const { digit } of placed) counts[digit]++
  return {
    date,
    method: { id: method.id, version: method.version, adds: [...method.adds] },
    digits,
    zeros: digits.filter((n) => n === 0).length,
    placed,
    counts,
    present: DIGITS.filter((n) => counts[n] > 0),
    missing: DIGITS.filter((n) => counts[n] === 0),
    repeated: DIGITS.filter((n) => counts[n] > 1),
    driver,
    conductor,
    planes: planes.map(({ id, numbers }) => {
      const present = numbers.filter((n) => counts[n] > 0)
      return { id, numbers, present, missing: numbers.filter((n) => counts[n] === 0), complete: present.length === 3 }
    }),
  }
}
