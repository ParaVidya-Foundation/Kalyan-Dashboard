import { z } from "zod"
import { birthInputSchema, chartOptionsSchema, placeSchema } from "../schema"
import { parseTime } from "../time"
import { EVENT_KINDS, MAX_AROUND_MINUTES, MAX_EVENTS, METHOD_IDS, PRECISIONS, type Precision } from "./rules"

const date = birthInputSchema.shape.date
const time = birthInputSchema.shape.time
const uniqueMethods = z.array(z.enum(METHOD_IDS)).min(1, "Choose at least one method.").max(3).refine((m) => new Set(m).size === m.length, "Choose each method once.")

export const eventSchema = z.strictObject({
  kind: z.enum(EVENT_KINDS),
  date,
  precision: z.enum(Object.keys(PRECISIONS) as [Precision, ...Precision[]]),
  note: z.string().trim().max(200).optional(),
})

/** What is asked: the birth details as known, how uncertain the time is, dated events and the methods to apply. */
export const rectificationSchema = z
  .strictObject({
    birth: z.strictObject({ name: birthInputSchema.shape.name, gender: birthInputSchema.shape.gender, date, place: placeSchema, utcOffsetMinutes: birthInputSchema.shape.utcOffsetMinutes }),
    window: z.discriminatedUnion("mode", [
      /** A time that is roughly known, and the minutes it may be wrong either way. */
      z.strictObject({ mode: z.literal("around"), time, minutes: z.number().int().min(1).max(MAX_AROUND_MINUTES) }),
      /** Unknown: anywhere between two clock times. An end at or before the start is on the next day. */
      z.strictObject({ mode: z.literal("range"), from: time, to: time }),
    ]),
    events: z.array(eventSchema).min(1, "Add at least one life event.").max(MAX_EVENTS),
    methods: uniqueMethods,
    options: chartOptionsSchema,
  })
  .refine((r) => r.events.every((e) => e.date >= r.birth.date), { path: ["events"], message: "An event can't be before the birth." })

export type RectificationInput = z.infer<typeof rectificationSchema>
export type LifeEvent = z.infer<typeof eventSchema>

/** A time the person confirms, as clock time at the birthplace. */
export const confirmSchema = z.strictObject({ confirm: z.strictObject({ date, time: z.string().refine((t) => parseTime(t) !== null, "Time must be HH:mm (24-hour)") }).nullable() })
