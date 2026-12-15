import { expect, it } from "vitest"
import { addMonths, dayOffset, monthDays, shiftDate } from "../calendar"

it("keeps the day, or uses the last day of a shorter month", () => {
  expect(addMonths("2001-01-31", 1)).toBe("2001-02-28")
  expect(addMonths("2000-02-29", 12)).toBe("2001-02-28")
  expect(addMonths("2000-01-15", -1)).toBe("1999-12-15")
})
it("knows leap years and weekdays", () => {
  expect(monthDays("1900-02-10")).toHaveLength(28)
  expect(monthDays("2000-02-10").at(-1)).toBe("2000-02-29")
  expect(dayOffset("2026-12-15")).toBe(2)
  expect(shiftDate("1999-12-31", 1)).toBe("2000-01-01")
})
