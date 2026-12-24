/** Spellings of the same Sanskrit word become one: Vaastu and Vastu, Shiva and Siva, Gītā and Geeta. */
const fold = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1/g, "$1").replace(/([bcdgkpst])h/g, "$1").replace(/w/g, "v")
const words = (text: string) => fold(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

const COMMON = new Set(words("a an and the of on in by for about book books"))

/** One letter wrong, missing or too many. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
}

/** Does the text have every word of the search, in any order? Longer words may have one mistake. */
export function matches(query: string, ...text: (string | undefined)[]): boolean {
  const all = words(query)
  const wanted = all.filter((w) => !COMMON.has(w))
  const have = words(text.filter(Boolean).join(" "))
  return (wanted.length ? wanted : all).every((w) => have.some((h) => h.startsWith(w) || (w.length > 3 && h.includes(w)) || (w.length > 4 && near(w, h))))
}
