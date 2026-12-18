/**
 * Ready-made citations, built only from what the paper's record holds.
 *
 * Names are stored as one text. The last word is taken as the family name, which is the usual
 * reading but wrong for some names (Tamil patronymics, for example), so the page asks readers to check.
 */
export type CiteInput = { title: string; authors: string[]; publishedAt: string; url: string; version: number; slug: string; language?: string; keywords?: string[]; abstract?: string }
export const CITATION_STYLES = { apa: "APA", mla: "MLA", chicago: "Chicago", bibtex: "BibTeX", ris: "RIS" } as const
export type CitationStyle = keyof typeof CITATION_STYLES

const SITE = "KALYAN Research"
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const TITLES = /^(dr|prof|professor|pt|pandit|shri|smt|mr|mrs|ms|acharya|swami|ar)\.?$/i

const clean = (s: string) => s.replace(/\s+/g, " ").trim()

export function splitName(name: string): { family: string; given: string } {
  const words = clean(name).split(" ")
  while (words.length > 1 && TITLES.test(words[0])) words.shift()
  return { family: words.at(-1) ?? "", given: words.slice(0, -1).join(" ") }
}
const initials = (given: string) => given.split(/[\s.]+/).filter(Boolean).map((w) => `${[...w][0].toUpperCase()}.`).join(" ")
const stop = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`)
const join = (names: string[], last: string) => (names.length < 2 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")}${names.length > 2 || last.startsWith(",") ? "," : ""} ${last.replace(/^,\s*/, "")} ${names.at(-1)}`)
/** Characters that mean something to LaTeX. */
const tex = (s: string) => clean(s).replace(/\\/g, "\\textbackslash{}").replace(/([&%$#_{}])/g, (m, c, at, all) => (all.slice(0, at).endsWith("\\textbackslash") || all.slice(0, at).endsWith("\\textbackslash{") ? m : `\\${c}`)).replace(/~/g, "\\textasciitilde{}").replace(/\^/g, "\\textasciicircum{}")

export function cite(style: CitationStyle, p: CiteInput): string {
  const date = new Date(p.publishedAt)
  const [y, month, day] = [date.getUTCFullYear(), MONTHS[date.getUTCMonth()], date.getUTCDate()]
  const names = p.authors.map(splitName)
  const title = clean(p.title)
  const first = names[0]
  const inverted = first ? (first.given ? `${first.family}, ${first.given}` : first.family) : ""
  const plain = names.map((n) => clean(`${n.given} ${n.family}`))

  switch (style) {
    case "apa": {
      const list = names.map((n) => (n.given ? `${n.family}, ${initials(n.given)}` : n.family))
      // Up to 20 authors are listed in full.
      const authors = list.length > 1 ? `${list.slice(0, -1).join(", ")}, & ${list.at(-1)}` : list[0] ?? SITE
      return `${stop(authors)} (${y}, ${month} ${day}). ${title} (Version ${p.version}). ${SITE}. ${p.url}`
    }
    case "mla": {
      const authors = names.length > 2 ? `${inverted}, et al` : names.length === 2 ? `${inverted}, and ${plain[1]}` : inverted
      return `${authors ? `${stop(authors)} ` : ""}“${stop(title)}” ${SITE}, version ${p.version}, ${day} ${month.length > 4 ? `${month === "September" ? "Sept" : month.slice(0, 3)}.` : month} ${y}, ${p.url}.`
    }
    case "chicago": {
      const authors = names.length > 10 ? `${[inverted, ...plain.slice(1, 7)].join(", ")}, et al` : join([inverted, ...plain.slice(1)], ", and")
      return `${authors ? `${stop(authors)} ` : ""}“${stop(title)}” ${SITE}, version ${p.version}. ${month} ${day}, ${y}. ${p.url}.`
    }
    case "bibtex": {
      const key = `${(first?.family ?? "kalyan").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "") || "kalyan"}${y}${p.slug.split("-")[0]}`
      const fields = {
        title: `{${tex(title)}}`,
        author: names.map((n) => (n.given ? `${tex(n.family)}, ${tex(n.given)}` : `{${tex(n.family)}}`)).join(" and "),
        year: y, month: month.slice(0, 3).toLowerCase(), howpublished: SITE, note: `Version ${p.version}`, url: p.url,
      }
      return `@misc{${key},\n${Object.entries(fields).filter(([, v]) => v !== "").map(([k, v]) => (k === "month" ? `  month = ${v}` : `  ${k} = {${v}}`)).join(",\n")}\n}`
    }
    case "ris":
      return [
        ["TY", "GEN"], ...names.map((n) => ["AU", n.given ? `${n.family}, ${n.given}` : n.family]), ["TI", title], ["PY", String(y)],
        ["DA", `${y}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${String(day).padStart(2, "0")}/`], ["PB", SITE], ["ET", `Version ${p.version}`],
        ...(p.keywords ?? []).map((k) => ["KW", clean(k)]), ...(p.abstract ? [["AB", clean(p.abstract)]] : []), ...(p.language ? [["LA", p.language]] : []), ["UR", p.url], ["ER", ""],
      ].map(([k, v]) => `${k}  - ${v}`).join("\r\n")
  }
}
