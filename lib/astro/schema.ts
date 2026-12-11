import { z } from "zod"
import { isValidTimeZone, parseIsoDate, parseTime } from "./time"

export const placeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().min(1).max(64).refine(isValidTimeZone, "Unknown time zone"),
  country: z.string().max(100).optional(),
})

export const birthInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  gender: z.enum(["male", "female", "other"]),
  date: z
    .string()
    .refine((s) => parseIsoDate(s) !== null, "Date must be YYYY-MM-DD")
    .refine((s) => {
      const y = Number(s.slice(0, 4))
      return y >= 1800 && y <= 2200
    }, "Year must be between 1800 and 2200"),
  time: z.string().refine((s) => parseTime(s) !== null, "Time must be HH:mm (24-hour)"),
  place: placeSchema,
  // Minutes east of UTC; fractions allowed for local mean time (e.g. 291.25 = +04:51:15).
  utcOffsetMinutes: z.number().finite().min(-14 * 60).max(14 * 60).optional(),
})

export const chartOptionsSchema = z
  .object({
    ayanamsa: z.enum(["lahiri", "raman", "krishnamurti", "fagan_bradley"]).optional(),
    nodeType: z.enum(["mean", "true"]).optional(),
    sunrise: z.enum(["upper-limb-refracted", "centre-refracted", "centre-geometric"]).optional(),
    dashaYear: z.enum(["julian", "sidereal", "tropical", "savana"]).optional(),
  })
  .optional()

export const generateRequestSchema = birthInputSchema.extend({
  options: chartOptionsSchema,
})

export type GenerateRequest = z.infer<typeof generateRequestSchema>
