import { foldText, searchForm, toKeywords } from "@/lib/books/text"

/**
 * Devanagari and roman Sanskrit made comparable. Pure functions.
 *
 * Nothing here changes a stored verse: `toIast` makes a second, roman copy by fixed rules, and the
 * other forms are only for searching.
 */

const VOWELS: Record<string, string> = { अ: "a", आ: "ā", इ: "i", ई: "ī", उ: "u", ऊ: "ū", ऋ: "ṛ", ॠ: "ṝ", ऌ: "ḷ", ॡ: "ḹ", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e" }
const SIGNS: Record<string, string> = { "ा": "ā", "ि": "i", "ी": "ī", "ु": "u", "ू": "ū", "ृ": "ṛ", "ॄ": "ṝ", "ॢ": "ḷ", "ॣ": "ḹ", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e" }
const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ṅ", च: "c", छ: "ch", ज: "j", झ: "jh", ञ: "ñ", ट: "ṭ", ठ: "ṭh", ड: "ḍ", ढ: "ḍh", ण: "ṇ", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "ḷ", व: "v", श: "ś", ष: "ṣ", स: "s", ह: "h",
}
const OTHER: Record<string, string> = { "ं": "ṃ", "ँ": "m̐", "ः": "ḥ", "ऽ": "’", "।": "|", "॥": "||", "ॐ": "oṃ" }
const VIRAMA = "्"
const NUKTA = "़"

export const isDevanagari = (text: string) => /[\u0900-\u097f]/.test(text)

/** Devanagari digits as 0-9, so that २.४७ is read as 2.47. */
export const toDigits = (text: string) => text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))

/** Devanagari in the scholarly roman alphabet (IAST). Other text stays as it is. */
export function toIast(text: string): string {
  let out = ""
  let open = false // the last consonant still carries its inherent "a"
  for (const c of toDigits(text.normalize("NFD").normalize("NFC"))) {
    if (c === NUKTA) continue
    if (SIGNS[c] !== undefined || c === VIRAMA) {
      out += c === VIRAMA ? "" : SIGNS[c]
      open = false
      continue
    }
    if (open) out += "a"
    open = CONSONANTS[c] !== undefined
    out += CONSONANTS[c] ?? VOWELS[c] ?? OTHER[c] ?? c
  }
  return open ? out + "a" : out
}

/**
 * Only the sounds, in one loose spelling: spaces, aspiration, length and nasals are ignored, because people
 * type a verse in many ways. "karmanye vadhikaraste", "karmaṇyevādhikāraste" and the Devanagari are equal.
 */
export function soundsOf(text: string): string {
  return foldText(toIast(text))
    .replace(/[^a-z]/g, "")
    .replace(/gy|jn|dny/g, "jn")
    .replace(/w/g, "v")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/([kgcjtdpbs])h/g, "$1")
    .replace(/m(?=[^aeiouyrlvm])/g, "n")
    .replace(/(.)\1+/g, "$1")
}

const SHINGLE = 8
/** Overlapping pieces of a typed verse, so that one wrong letter does not hide it. */
export function shingles(text: string): string[] {
  const sounds = soundsOf(text)
  return [...new Set(Array.from({ length: Math.max(0, sounds.length - SHINGLE + 1) }, (_, i) => sounds.slice(i, i + SHINGLE)))].slice(0, 80)
}

/** For the word index: Sanskrit "c" is written "ch" in English, as in chitta. */
const romanWords = (text: string) => (isDevanagari(text) ? toIast(text).replace(/c(?!h)/g, "ch") : text)
export const scriptureSearchForm = (text: string) => searchForm(romanWords(text))

const SMALL = new Set("ka ke ki ko kaa mein men main se par aur hai hain tha the kya kyaa kaun kaise kyon kyom kab kahan yah vah iska iske uska uske bare baare batao bataiye arth matlab anusar shlok shloka verse gita scripture scriptures".split(" "))
/** The words of a question worth searching for, in either script. */
export const scriptureKeywords = (...texts: string[]) => toKeywords(...texts.map(romanWords)).split(" ").filter((w) => w && !SMALL.has(w)).join(" ")

/** Cut a long text at sentence ends into parts of at most `max` characters. */
export function splitText(text: string, max = 1300): string[] {
  const sentences = text.split(/(?<=[।॥.!?]["'’”)\]]?)\s+/u).flatMap((s) => {
    const cut: string[] = []
    while (s.length > max) {
      const at = s.lastIndexOf(" ", max)
      cut.push(s.slice(0, at > 0 ? at : max))
      s = s.slice(at > 0 ? at + 1 : max)
    }
    return [...cut, s]
  })
  const parts: string[] = []
  for (const sentence of sentences) {
    const last = parts.length - 1
    // A short remainder joins the part before it instead of standing alone.
    if (last >= 0 && parts[last].length + sentence.length + 1 <= max) parts[last] += ` ${sentence}`
    else if (sentence.trim()) parts.push(sentence)
  }
  return parts
}

/** Cut a poem into parts of at most `max` characters, at the end of a line and if possible of a sentence. */
export function splitVerse(text: string, max = 1300): string[] {
  const parts: string[] = []
  let lines: string[] = []
  let size = 0
  for (const line of text.split("\n")) {
    if (size + line.length + 1 > max && lines.length) {
      const stop = lines.findLastIndex((l) => /[.!?]["'’”)\]]*$/.test(l))
      const keep = stop >= lines.length / 2 ? stop + 1 : lines.length
      parts.push(lines.slice(0, keep).join("\n"))
      lines = lines.slice(keep)
      size = lines.reduce((n, l) => n + l.length + 1, 0)
    }
    lines.push(line)
    size += line.length + 1
  }
  return lines.length ? [...parts, lines.join("\n")] : parts
}
