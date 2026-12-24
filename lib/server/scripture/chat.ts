import "server-only"
import { createHash } from "node:crypto"
import { SCHOOL_IDS, schoolsIn, type School } from "@/lib/scripture/catalog"
import { checkDraft } from "@/lib/scripture/grounding"
import { byVerse, countAt, isFlat, verseExists, versesNamed, worksIn, type Chapters } from "@/lib/scripture/refs"
import { isDevanagari, scriptureKeywords, shingles } from "@/lib/scripture/sanskrit"
import type { Attribution, Quote, ScriptureAnswer, ScriptureEvent, ScriptureScope, VerseCard } from "@/lib/scripture/types"
import { BookChatError, limitError } from "../books/chat"
import type { Turn } from "../books/llm"
import { ProviderError } from "../books/providers"
import { SCRIPTURE_PROMPT, type PromptPassage, type ScriptureModel, type ScripturePlan } from "./llm"
import type { Hit, Library, ScriptureStore } from "./store"

/**
 * One question to the scriptures:
 *
 *   verse number or typed verse → that verse; otherwise search by meaning and words → rerank
 *   → gather translation and commentaries of the best verses → model → check every quotation → show
 *
 * Verses, translations, names and verse numbers on the screen come from the library. The model only
 * writes the explanation, and `checkDraft` removes what the sources do not support.
 */

export type ScriptureDeps = {
  store: ScriptureStore
  model: ScriptureModel
  embed: (text: string) => Promise<string | null>
  rerank?: (question: string, hits: Hit[]) => Promise<Hit[]>
  /** As in Book AI Chat: from `strong` no rewriting is needed; below `weak` the texts are silent. */
  levels: { strong: number; weak: number }
}
type Finding = Omit<ScriptureDeps, "model">
export type Focus = { work: string; verse: string }

const CANDIDATES = 30
/** What the model reads: enough for several verses and schools, small enough for the free quota. */
const MAX_PASSAGES = 12
const MAX_CHARS = 14_000
const MAX_FOCUS = 3

const COMPARE = /\b(?:compar\w*|differ\w*|versus|vs\.?|schools?|traditions?|commentators?|interpretations?|disagree\w*)\b|तुलना|अंतर|अन्तर|भेद|मतभेद|परंपरा|परम्परा|सम्प्रदाय|संप्रदाय|भाष्य/iu
/** A typed verse: Devanagari with a danda, or several long roman Sanskrit words. Checked against the texts, so a wrong guess costs nothing. */
const TYPED = 14

export type Findings = { hits: Hit[]; focus: Focus[]; exact: boolean; compare: boolean; missing: string | null; library: Library; question: string }

export async function findPassages(scope: ScriptureScope, plan: ScripturePlan | null, { store, embed, rerank }: Finding): Promise<Findings> {
  const { question, schools, languages } = scope
  const library = await store.library()
  const loaded = new Set(library.editions.map((e) => e.work))
  const works = (scope.works.length ? scope.works : worksIn(question)).filter((w) => loaded.has(w))
  const compare = (plan?.compare ?? false) || COMPARE.test(question) || schoolsIn(question).length > 1 || schools.length > 1
  const base = { compare, library, question: plan?.question ?? question }

  // 1. A verse number. Without a named work it counts only when there is just one it can mean.
  const place = works.length === 1 ? works[0] : loaded.size === 1 && !worksIn(question).length ? [...loaded][0] : null
  const work = library.works.find((w) => w.slug === place)
  const wanted = work ? [...new Set([question, plan?.question ?? ""].flatMap((q) => versesNamed(q, work.chapters)))].slice(0, 24) : []
  if (place && work && wanted.length) {
    const real = wanted.filter((v) => verseExists(work.chapters, v))
    if (!real.length) return { ...base, hits: [], focus: [], exact: true, missing: noSuchVerse(work.title, work.chapters, wanted[0]) }
    const hits = within(await store.at(place, real), schools, languages)
    return { ...base, hits, focus: real.map((verse) => ({ work: place, verse })), exact: true, missing: null }
  }

  // 2. A verse somebody typed, in either script and any spelling.
  const pieces = shingles(isDevanagari(question) ? (question.match(/[\u0900-\u097f\s]+/gu) ?? []).join(" ") : question)
  if (pieces.length >= TYPED - 8 + 1) {
    const [best] = await store.find(pieces, works)
    if (best) {
      const focus = best.verses.map((verse) => ({ work: best.work, verse }))
      return { ...base, hits: within(await store.at(best.work, best.verses), schools, languages), focus, exact: true, missing: null }
    }
  }

  // 3. A subject.
  const asked = plan?.question ?? question
  let hits = await store.search({ embedding: await embed(asked), keywords: scriptureKeywords(asked, plan?.keywords ?? "", isDevanagari(question) ? question : ""), works, schools, languages, limit: CANDIDATES })
  if (rerank && hits.length) hits = await rerank(asked, hits)
  return { ...base, hits, focus: [], exact: false, missing: null }
}

const within = (hits: Hit[], schools: string[], languages: string[]) => hits.filter((h) => (h.kind !== "commentary" || !schools.length || schools.includes(h.school ?? "")) && (h.kind === "text" || !languages.length || languages.includes(h.language)))

function noSuchVerse(title: string, chapters: Chapters, verse: string) {
  const chapter = verse.split(".").slice(0, -1).join(".")
  const count = countAt(chapters, verse)
  if (isFlat(chapters)) return `There is no verse ${verse} in the ${title}: it has ${count} verses in the text used here.`
  if (!count && chapters[Number(verse.split(".")[0]) - 1]) return `There is no verse ${verse} in the ${title} as it is numbered in the text used here.`
  return count ? `There is no verse ${verse} in the ${title}: chapter ${chapter} has ${count} verses in the text used here.` : `There is no verse ${verse} in the ${title}: it has ${chapters.length} chapters.`
}

/** One comment can fill hundreds of parts and the database returns a limited number, so a few verses are read one by one. */
async function versesAt(store: Pick<ScriptureStore, "at">, work: string, verses: string[]): Promise<Hit[]> {
  if (verses.length > MAX_FOCUS) return store.at(work, verses)
  return [...new Map((await Promise.all(verses.map((v) => store.at(work, [v])))).flat().map((h) => [h.id, h])).values()]
}

/** The verses an answer is about: named ones, or those behind the best results. */
function chooseFocus({ focus, hits }: Findings): Focus[] {
  if (focus.length) return focus.slice(0, 12)
  const points = new Map<string, Focus & { points: number }>()
  hits.slice(0, 12).forEach((h, i) => {
    // A joint comment on many verses says little about each of them.
    for (const verse of h.verses.slice(0, 3)) {
      const key = `${h.work} ${verse}`
      const old = points.get(key) ?? { work: h.work, verse, points: 0 }
      points.set(key, { ...old, points: old.points + 1 / (i + 2) / Math.min(3, h.verses.length) })
    }
  })
  return [...points.values()].sort((a, b) => b.points - a.points).slice(0, MAX_FOCUS)
}

const words = (text: string) => new Set(scriptureKeywords(text).split(" "))
/** The part of a long comment that shares most words with the question. */
function bestPart(parts: Hit[], asked: Set<string>) {
  const score = (h: Hit) => [...words(h.content)].filter((w) => asked.has(w)).length - h.part * 0.1
  return parts.reduce((best, h) => (score(h) > score(best) ? h : best))
}

/** Translation and commentaries of the chosen verses first, then the other results. */
export function choosePassages(found: Findings, focus: Focus[], around: Hit[]): Hit[] {
  const asked = words(`${found.question}`)
  const chosen: Hit[] = []
  let size = 0
  const add = (h: Hit | undefined) => {
    if (!h || chosen.length >= MAX_PASSAGES || chosen.some((c) => c.id === h.id) || size + h.content.length > MAX_CHARS) return
    chosen.push(h)
    size += h.content.length
  }
  const rank = new Map(found.hits.map((h, i) => [h.id, i]))
  const many = focus.length > MAX_FOCUS
  for (const f of focus) {
    const here = around.filter((h) => h.work === f.work && h.verses.includes(f.verse))
    // A canto has several parts: the ones that answer the question, not its beginning.
    for (const parts of Map.groupBy(here.filter((h) => h.kind === "translation"), (h) => h.edition).values()) {
      const hit = parts.filter((h) => rank.has(h.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
      if (hit.length) hit.slice(0, 2).forEach(add)
      else add(parts.length > 1 && !found.exact ? bestPart(parts, asked) : parts[0])
    }
    if (many) continue
    // One comment per edition: English before Sanskrit of the same teacher, every school when comparing.
    const editions = [...new Set(here.filter((h) => h.kind === "commentary").map((h) => h.edition))].sort((a, b) => Number(here.find((h) => h.edition === b)!.language === "en") - Number(here.find((h) => h.edition === a)!.language === "en"))
    const schools = new Set<string | null>()
    for (const edition of editions) {
      const parts = here.filter((h) => h.edition === edition)
      const found = parts.filter((h) => rank.has(h.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)[0]
      if (schools.has(parts[0].school)) continue
      schools.add(parts[0].school)
      add(found ?? bestPart(parts, asked))
    }
  }
  if (!found.exact) for (const h of found.hits) if (h.kind !== "text") add(h)
  return chosen
}

export type Emit = (event: ScriptureEvent) => void

/** Answer without limits, conversation or cache: also used by the terminal and the quality tests. */
export async function answerScripture(scope: ScriptureScope, history: Turn[], deps: ScriptureDeps, emit: Emit = () => {}): Promise<ScriptureAnswer> {
  const { store, model, levels } = deps
  const used = { input: 0, output: 0 }
  const rewrite = async () => {
    const { plan, usage } = await model.plan(scope.question, history)
    used.input += usage.input
    used.output += usage.output
    return plan
  }
  try {
    let plan = history.length ? await rewrite() : null
    let found = await findPassages(scope, plan, deps)
    if (!found.library.editions.length) return empty("not_available", NOTHING_YET)
    if (found.missing) return empty("no_such_verse", found.missing)
    const best = Math.max(0, ...found.hits.map((h) => h.similarity))
    if (!found.exact && !plan && (best < levels.strong || isDevanagari(scope.question))) {
      plan = await rewrite()
      const again = await findPassages(scope, plan, deps)
      if (again.missing) return empty("no_such_verse", again.missing)
      found = { ...again, hits: again.exact ? again.hits : [...new Map([...again.hits, ...found.hits].map((h) => [h.id, h])).values()] }
    }
    const absent = notLoaded(scope, found.library)
    if (absent) return empty("not_available", absent)
    if (!found.exact && !found.hits.some((h) => h.similarity >= levels.weak || h.keywordRank > 0)) return empty("not_found", NOT_FOUND)

    const focus = chooseFocus(found)
    const byWork = Map.groupBy(focus, (f) => f.work)
    const around = (await Promise.all([...byWork].map(([work, list]) => versesAt(store, work, list.map((f) => f.verse))))).flat()
    const inScope = within(around, scope.schools, scope.languages)
    const passages = choosePassages(found, focus, inScope)
    if (!passages.length) return empty("not_found", NOT_FOUND)
    const chosen = new Set(passages.map((p) => p.id))
    const cards = await verseCards(focus, around, found.library, store, chosen)
    emit({ type: "verses", verses: cards })
    emit({ type: "stage", stage: "writing" })

    const hindi = isDevanagari(scope.question) && !passages.some((p) => p.kind === "translation" && p.language === "hi")
    const sanskrit = new Map(around.filter((h) => h.kind === "text").flatMap((h) => h.verses.map((v) => [`${h.work} ${v}`, h.content])))
    const editions = new Map(found.library.editions.map((e) => [e.edition, e]))
    const title = (work: string) => found.library.works.find((w) => w.slug === work)?.title ?? work
    const prompt = passages.map((h): PromptPassage => {
      const e = editions.get(h.edition)!
      const verse = `${title(h.work)} ${span(h.verses)}`
      const about = h.kind === "commentary" ? `${verse}, commentary by ${e.author}${e.translator ? `, translated by ${e.translator}` : e.language === "sa" ? ", in Sanskrit" : ""}` : `${verse}, translated by ${e.translator}`
      return { id: h.id, kind: h.kind, school: h.school, verses: h.verses, content: h.content, about, ...(h.kind === "translation" && sanskrit.has(`${h.work} ${h.verses[0]}`) ? { sanskrit: sanskrit.get(`${h.work} ${h.verses[0]}`) } : {}) }
    })
    const { draft, usage } = await model.answer({ question: scope.question, standalone: plan?.question ?? scope.question, history, passages: prompt, hindi })
    used.input += usage.input
    used.output += usage.output
    const checked = checkDraft(draft, prompt)
    if (checked?.removed.length) console.warn(`[scripture] removed ${checked.removed.length} part(s): ${[...new Set(checked.removed)].join("; ")}`)
    if (!checked) return { ...empty("not_found", NOT_FOUND), verses: found.exact ? cards : [] }

    const quotes: Quote[] = []
    const number = (passage: number, text: string) => {
      const h = passages[passage]
      const known = quotes.find((q) => q.from.edition === h.edition && q.address === h.address && q.text === text)
      if (known) return known.n
      quotes.push({ n: quotes.length + 1, work: h.work, workTitle: title(h.work), verse: h.verses[0], address: h.address, page: h.page, text: text.slice(0, 600), from: attribution(editions.get(h.edition)!) })
      return quotes.length
    }
    const parts = checked.parts.map((p) => ({ role: p.role, school: p.school, text: p.text, quotes: [...new Set(p.quotes.map((q) => number(q.passage, q.text)))] }))
    // Show the verses the answer rests on; when verses were asked for, all of those.
    const cited = new Set(checked.parts.flatMap((p) => p.quotes.map((q) => `${passages[q.passage].work} ${passages[q.passage].verses[0]}`)))
    const extra = [...cited].filter((k) => !focus.some((f) => `${f.work} ${f.verse}` === k)).map((k) => ({ work: k.slice(0, k.indexOf(" ")), verse: k.slice(k.indexOf(" ") + 1) }))
    const more = extra.length ? (await Promise.all([...Map.groupBy(extra, (f) => f.work)].map(([work, list]) => versesAt(store, work, list.map((f) => f.verse))))).flat() : []
    const shown = [...cards.filter((c) => found.exact || cited.has(`${c.work} ${c.verse}`)), ...(await verseCards(extra, more, found.library, store, chosen))]
    for (const { passage, text } of hindi ? checked.hindi : []) {
      const card = shown.find((c) => c.work === passages[passage].work && passages[passage].verses.includes(c.verse))
      if (card) card.aiHindi = text
    }
    const wanted = scope.schools.length ? scope.schools : found.compare ? schoolsIn(scope.question).concat(schoolsIn(plan?.question ?? "")) : schoolsIn(scope.question)
    const silent = SCHOOL_IDS.filter((s): s is School => wanted.includes(s) && !passages.some((p) => p.school === s))
    return { conversationId: null, messageId: null, status: "answered", message: "", parts, verses: shown.sort((a, b) => a.work.localeCompare(b.work) || byVerse(a.verse, b.verse)), quotes, silent, missing: unanswered(draft.missing), followUps: draft.followUps.map((q) => q.trim()).filter(Boolean).slice(0, 3) }
  } finally {
    if (used.input) void Promise.all([store.count("scripture.tokens_in", used.input), store.count("scripture.tokens_out", used.output)]).catch(() => {})
  }
}

const span = (verses: string[]) => (verses.length > 1 ? `${verses[0]}-${verses.at(-1)!.split(".").pop()}` : verses[0])
export const attribution = ({ edition, title, kind, language, school, author, translator, year, source, sourceUrl, licence }: Attribution): Attribution => ({ edition, title, kind, language, school, author, translator, year, source, sourceUrl, licence })

export async function verseCards(focus: Focus[], hits: Hit[], library: Library, store: Pick<ScriptureStore, "links">, /** Of a long text only these parts; without it, all of it. */ parts?: Set<number>): Promise<VerseCard[]> {
  const editions = new Map(library.editions.map((e) => [e.edition, e]))
  const title = (work: string) => library.works.find((w) => w.slug === work)?.title ?? work
  const links = new Map((await Promise.all([...Map.groupBy(focus, (f) => f.work)].map(async ([work, list]) => [work, await store.links(work, list.map((f) => f.verse))] as const))))
  return focus.flatMap(({ work, verse }): VerseCard[] => {
    const here = hits.filter((h) => h.work === work && h.verses.includes(verse))
    const text = here.find((h) => h.kind === "text")
    const translations = [...Map.groupBy(here.filter((h) => h.kind === "translation"), (h) => `${h.edition} ${h.address}`).values()].map((all) => {
      const some = parts && all.length > 1 ? all.filter((h) => parts.has(h.id)) : all
      const shown = some.length ? some : all.slice(0, 1)
      const text = shown.map((h, i) => (i && h.part !== shown[i - 1].part + 1 ? `…\n${h.content}` : h.content)).join("\n")
      return { text: `${shown[0].part ? "…\n" : ""}${text}${shown.at(-1)!.part < all.at(-1)!.part ? "\n…" : ""}`, from: attribution(editions.get(all[0].edition)!) }
    })
    if (!text && !translations.length) return []
    return [{
      work, workTitle: title(work), verse, sanskrit: text?.content ?? null, roman: text?.roman ?? null, textFrom: text ? attribution(editions.get(text.edition)!) : null, translations,
      related: (links.get(work) ?? []).filter((l) => l.verse === verse).map((l) => ({ work: l.toWork, workTitle: title(l.toWork), verse: l.toVerse, basis: l.basis })),
    }]
  })
}

/** A question about a text that is only in the catalogue. */
function notLoaded(scope: ScriptureScope, library: Library): string | null {
  const named = worksIn(scope.question).concat(scope.works)
  if (!named.length || named.some((w) => library.editions.some((e) => e.work === w))) return null
  const absent = library.works.filter((w) => named.includes(w.slug))
  return absent.length ? `The library has no text of the ${absent.map((w) => w.title).join(" or the ")} yet, so I can't answer from it.` : null
}

const NOTHING_YET = "The library has no scripture text yet."
const NOT_FOUND = "I couldn't find enough support for an answer in the texts loaded so far, so I won't guess. Try naming a verse, or other words."
/** A model sometimes writes "None." where it should leave the field empty. */
const unanswered = (missing: string) => (/^(?:none|nothing|n\/a|no|nil|-|कुछ नहीं|कोई नहीं)?[\s.।]*$/iu.test(missing.trim()) ? "" : missing.trim())
const empty = (status: ScriptureAnswer["status"], message: string): ScriptureAnswer => ({ conversationId: null, messageId: null, status, message, parts: [], verses: [], quotes: [], silent: [], missing: "", followUps: [] })

const VERSES_ONLY = "The AI explanation isn't available right now. These are the verses that best match your question."

/** The best verses without an explanation: for when there is no AI service, or its free allowance is used up. */
export async function showVerses(scope: ScriptureScope, deps: Finding): Promise<ScriptureAnswer> {
  const found = await findPassages(scope, null, deps)
  if (!found.library.editions.length) return empty("not_available", NOTHING_YET)
  if (found.missing) return empty("no_such_verse", found.missing)
  const absent = notLoaded(scope, found.library)
  if (absent) return empty("not_available", absent)
  const focus = chooseFocus(found)
  const around = (await Promise.all([...Map.groupBy(focus, (f) => f.work)].map(([work, list]) => versesAt(deps.store, work, list.map((f) => f.verse))))).flat()
  const verses = await verseCards(focus, around, found.library, deps.store, new Set(found.hits.map((h) => h.id)))
  return verses.length ? { ...empty("verses_only", VERSES_ONLY), verses } : empty("not_found", NOT_FOUND)
}

/** A question from the site: limits, conversation, cache and saving around `answerScripture`. */
export async function askScripture(input: ScriptureScope & { userId: string; conversationId: string | null }, deps: Finding & { model: ScriptureModel | null }, emit: Emit): Promise<ScriptureAnswer> {
  const { store, model } = deps
  const limit = await store.take(input.userId)
  if (limit) throw limitError(limit)
  emit({ type: "stage", stage: "searching" })
  const history = input.conversationId ? await store.history(input.conversationId) : []
  if (!history) throw new BookChatError("This conversation no longer exists. Please start a new one.", 404)

  const key = history.length || !model ? null : await cacheKey(input, store, model.id)
  let answer = key ? await store.cached(key).catch(() => null) : null
  if (!answer) {
    answer = model
      ? await answerScripture(input, history, { ...deps, model }, emit).catch((error) => {
          if (!(error instanceof ProviderError)) throw error
          console.error("[scripture]", error.message)
          return showVerses(input, deps)
        })
      : await showVerses(input, deps)
    if (key && answer.status === "answered") await store.remember(key, answer).catch((e) => console.error("[scripture] answer not cached", e))
  }
  void store.count("scripture.question").catch(() => {})
  // A failed save must not cost the person an answer they waited for.
  const saved = await store.save({ userId: input.userId, conversationId: input.conversationId, question: input.question, answer }).catch((error) => {
    console.error("[scripture] conversation not saved", error)
    return { conversationId: input.conversationId, messageId: null }
  })
  return { ...answer, ...saved }
}

async function cacheKey(input: ScriptureScope, store: ScriptureStore, model: string) {
  const { editions } = await store.library()
  const question = input.question.normalize("NFC").toLowerCase().replace(/[\s?!]+/g, " ").trim()
  // Which editions this person may see is part of the key, so an administrator's answer never reaches others.
  return createHash("sha256").update(JSON.stringify(["scripture", SCRIPTURE_PROMPT, model, editions.map((e) => `${e.edition}:${e.version}`), question, [...input.works].sort(), [...input.schools].sort(), [...input.languages].sort()])).digest("hex")
}
