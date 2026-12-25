/**
 * Whose words are they? A traditional commentary first lets an opponent speak, sometimes for pages, and then
 * refutes him. Quoting such a passage as the commentator's teaching turns it into its opposite, so these
 * stretches are found here and kept away from the answers. When in doubt a stretch counts as the opponent's:
 * a comment not used is a smaller loss than a teacher misquoted.
 */
export type CommentPart = { part: number; content: string }

/** Long debates whose turning points no phrase gives away, read by hand in Thibaut's translations: [first part, last part]. */
const DEBATES: Record<string, [number, number][]> = {
  "brahma-sutra-ramanuja-en 1.1.1": [[8, 13], [28, 61], [185, 190], [264, 267]],
  "brahma-sutra-ramanuja-en 1.1.2": [[1, 3], [10, 10]],
  "brahma-sutra-ramanuja-en 1.1.3": [[0, 16], [25, 25]],
  "brahma-sutra-ramanuja-en 1.1.4": [[1, 44]],
  "brahma-sutra-ramanuja-en 1.1.13": [[0, 9], [19, 21], [26, 27], [42, 43]],
  "brahma-sutra-ramanuja-en 2.1.15": [[0, 47], [58, 60]],
  "brahma-sutra-shankara-en 1.1.4": [[3, 7], [25, 25]],
  "brahma-sutra-shankara-en 2.1.14": [[3, 4]],
  "brahma-sutra-shankara-en 2.2.28": [[0, 3]],
}

const SAYS = "(?:\\s+(?:now|here|again|further|perhaps|moreover))*\\s+(?:maintains?|says?|argues?|contends?|rejoins?|replies|reply|restates?|raises?|objects?|urges?|holds?|asserts?|teach(?:es)?|goes on|points? out|may|will|might|thinks?)\\b"
const OPENS = `(?:objection|objections) (?:is|are|will|may|might|here)\\b(?! (?:invalid|unfounded|without|also is|untenable|we))|(?:the following|a further|another|a new) objections?|objection\\s*[)\\]}]\\s*:|it (?:may|might|will|could) (?:here |perhaps |possibly |now )*be (?:said|objected|urged|argued)|(?:purvapakshin|purvapaksha|opponent|objector|bauddhas?|buddhists?|sankhyas?|vaiseshikas?|mimamsakas?|naiyayikas?|jainas?|materialists?|dvaitavadin)\\)?${SAYS}|(?:some|others)(?: \\w+)?(?: \\w+)? (?:hold|maintain|say|raise|think|are of opinion|object)\\b|prima facie view|here the purvapaksh`
const CLOSES = "we (?:, the vedantins,? )?reply|make the following reply|\\bnot so\\b|\\bby no means\\b|siddhanta|untenable|we refute|we ward off|without force|(?:objections?|arguments?|reasoning)[^.]{0,30} (?:is|are) (?:invalid|unfounded|without force)|[(\\[{]\\s*a[^\\s:)]{2,9}[)\\]}j]\\s*:"
/** These end an opponent's speech that may have begun without a sign. */
const ENDS_ALL = "to (?:all )?this(?: argumentation| reasoning| argument| view)?,?(?: we\\b| \\(?the vedantins?)[^.]{0,40}?(?:reply|answer)|(?:next|following) sutra (?:replies|refutes|disposes|gives|answers|declares|rejects)"
const MARK = new RegExp(`(?<all>${ENDS_ALL})|(?<closes>${CLOSES})|(?<opens>${OPENS})`, "giu")

/** Same length as the text, so that positions stay true. */
const plain = (text: string) => text.replace(/[ûúū]/giu, "u").replace(/[âáāã]/giu, "a").replace(/[îíī]/giu, "i").replace(/\n/g, " ")

/** For each part of one comment, the stretches that are not the commentator's own view. */
export function opponents(edition: string, address: string, parts: CommentPart[]): Map<number, string[]> {
  const sorted = [...parts].sort((a, b) => a.part - b.part)
  const starts: number[] = []
  let whole = ""
  for (const p of sorted) {
    starts.push(whole.length)
    whole += `${p.content}\n`
  }
  const spans: { from: number; to: number }[] = []
  let closed = 0
  let open: number | null = null
  for (const m of plain(whole).matchAll(MARK)) {
    if (m.groups!.opens) open ??= m.index
    else {
      if (m.groups!.all) spans.push({ from: closed, to: m.index })
      else if (open !== null) spans.push({ from: open, to: m.index })
      open = null
      closed = m.index
    }
  }
  if (open !== null) spans.push({ from: open, to: whole.length })
  const debates = DEBATES[`${edition} ${address}`] ?? []
  return new Map(sorted.map((p, i) => {
    if (debates.some(([a, b]) => p.part >= a && p.part <= b)) return [p.part, [p.content]]
    const from = starts[i]
    const to = from + p.content.length
    return [p.part, spans.filter((s) => s.from < to && s.to > from).map((s) => whole.slice(Math.max(s.from, from), Math.min(s.to, to)).trim()).filter((t) => t.length > 20)]
  }))
}
