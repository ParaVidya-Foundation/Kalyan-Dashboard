/** One stretch of an edition: a verse, or a commentary on one or more verses. */
export type SourcePassage = {
  chapter: number
  /** The edition's own number, as printed: "2.47" or "2.42-44". */
  address: string
  /** The same place in the work's main numbering. Usually one verse; several for a joint comment. */
  verses: string[]
  /** Where each printed page begins in `content`, if the source has pages. */
  pages?: { at: number; page: string }[]
  content: string
  /** A poem: its lines are kept when it is cut into parts. */
  verse?: boolean
}

export type SourceLink = { verse: string; toWork: string; toVerse: string; basis: string }

export type SourceResult = {
  passages: SourcePassage[]
  /** What an administrator should know: skipped verses, wrong numbers. Never hidden. */
  warnings: string[]
}

/** A file at a fixed version. A changed file is refused, so that a text never changes unnoticed. */
export type SourceFile = {
  url: string
  sha256: string
  /** Leaves only the text itself, for files whose frame changes although the text does not. The fingerprint is of the result. */
  clean?: (raw: string) => string
}
export type ReadFile = (file: SourceFile) => Promise<string>
