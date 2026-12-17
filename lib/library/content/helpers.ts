import type { Reference, RefKind } from "../types"

/** A reference whose locator has not been checked against a copy yet (the default for new entries). */
export const ref = (source: string, note?: string, chapter?: string, kind: RefKind = "classical"): Reference => ({ source, kind, chapter, note, checked: false })
export const modern = (source: string, note?: string): Reference => ref(source, note, undefined, "modern")
export const kalyan = (note: string): Reference => ref("kalyan-conventions", note, undefined, "modern")
export const mw = (note = "Meaning of the word."): Reference => ref("monier-williams", note, undefined, "modern")
