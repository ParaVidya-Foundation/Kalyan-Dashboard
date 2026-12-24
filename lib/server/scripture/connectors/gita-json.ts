import { toDigits } from "@/lib/scripture/sanskrit"
import { byVerse } from "@/lib/scripture/refs"
import type { SourcePassage, SourceResult } from "./types"

/** The Gita Initiative's data (github.com/gita/gita): verses, and the Sanskrit commentaries of each teacher. */

type Verse = { id: number; chapter_number: number; verse_number: number; text: string }
type Comment = { authorName: string; verse_id: number; description: string; lang: string }

/** Chapter numbers as printed at the end of a verse ("।।2.47।।") and at the start of a comment. */
const MARK = /।।\s*([\d.\s,–—-]+?)\s*।।/u
const tidy = (text: string) => text.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim()

export function readVerses(json: string): SourceResult {
  const warnings: string[] = []
  const passages = (JSON.parse(json) as Verse[]).map((v): SourcePassage => {
    const address = `${v.chapter_number}.${v.verse_number}`
    const text = tidy(v.text)
    const printed = MARK.exec(toDigits(text))?.[1].trim()
    if (printed !== address) warnings.push(`${address}: the source prints ${printed ? `the number ${printed}` : "no number"} in this verse.`)
    return {
      chapter: v.chapter_number,
      address,
      verses: [address],
      // The number is kept as the address; "उवाच" runs into the verse in some records.
      content: text.replace(MARK, "॥").replace(/।।/g, "॥").replace(/(उवाच)(?=[^\s।॥])/u, "$1\n").replace(/।(?=[^\s।॥])/gu, "।\n").trim(),
    }
  })
  return { passages: passages.sort((a, b) => byVerse(a.address, b.address)), warnings }
}

const NO_COMMENT = /did not comment|no commentary/i

/** One teacher's commentary. The source repeats a joint comment under each of its verses; it is kept once. */
export function readCommentary(verses: string, comments: string, author: string): SourceResult {
  const places = new Map((JSON.parse(verses) as Verse[]).map((v) => [v.id, v]))
  const warnings: string[] = []
  const passages: SourcePassage[] = []
  const rows = (JSON.parse(comments) as Comment[]).filter((c) => c.authorName === author).map((c) => ({ ...c, at: places.get(c.verse_id)! }))
  if (!rows.length) throw new Error(`The source has no commentary by ${author}`)
  if (rows.some((r) => !r.at)) throw new Error("A comment belongs to a verse that is not there")
  let previous = ""
  let wrong = 0
  for (const row of rows.sort((a, b) => a.at.chapter_number - b.at.chapter_number || a.at.verse_number - b.at.verse_number)) {
    const verse = `${row.at.chapter_number}.${row.at.verse_number}`
    const text = tidy(row.description)
    const mark = MARK.exec(toDigits(text).slice(0, 60))
    const content = text.replace(/^[^\p{L}]*।।[\d०-९.\s,–—-]+।।/u, "").replace(/^[\s,–—-]+/u, "").trim()
    if (content.length < 12 || NO_COMMENT.test(content.slice(0, 200))) {
      previous = ""
      continue
    }
    const range = mark?.[1].match(/\d+\.\d+/g) ?? []
    if (range.length && (byVerse(range[0]!, verse) > 0 || byVerse(range.at(-1)!, verse) < 0)) wrong++
    const last = passages.at(-1)
    if (content === previous && last?.chapter === row.at.chapter_number) {
      last.verses.push(verse)
      last.address = `${last.verses[0]}-${verse.split(".")[1]}`
    } else passages.push({ chapter: row.at.chapter_number, address: verse, verses: [verse], content })
    previous = content
  }
  if (wrong) warnings.push(`${wrong} comments carry another verse number in their text than the verse they are filed under. They are shown under the verse given by the source.`)
  return { passages, warnings }
}
