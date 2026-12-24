/** Text helpers of the account pages. Apart from details.ts, so that pages that only need these don't load the validation library. */

/** Trim, and drop control and text-direction characters that could disguise what others see. */
export const cleanText = (s: string) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim()

/** The person's own folders for a kundli. */
export const MAX_TAGS = 10
export const cleanTags = (tags: readonly string[]) => Array.from(new Set(tags.map((t) => cleanText(t).slice(0, 40).trim()).filter(Boolean))).slice(0, MAX_TAGS)
