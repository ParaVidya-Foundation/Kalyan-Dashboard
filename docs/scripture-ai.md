# Scripture AI

Answers questions about Hindu scriptures from texts whose verses, translators and licences are known. Ten texts can be asked; all 52 are listed on `/education/Books`, and "Ask AI" appears by itself on those with a public edition in the database. The plan for the others is in [scripture-ai-proposal.md](scripture-ai-proposal.md); `gap` in the catalogue says what each still lacks.

| Page | For |
| --- | --- |
| `/education/chat?scripture=bhagavad-gita` | Opened from the Scriptures list on `/education/Books`. Questions, with history and saved answers (sign-in needed to ask) |
| `/education/scriptures/bhagavad-gita/2` | Reading a chapter; commentaries open under each verse. Works without AI |
| `/admin/scripture` | Rights, import notes, who may see an edition, search test. Needs `books.manage` and two-step sign-in |

## What an answer consists of

Every layer has its own label, and only one is written by a model:

1. **Original scripture**, **translation** and **traditional commentary** are printed from the database.
2. **AI explanation**: paragraphs that each carry at least one quotation. `lib/scripture/grounding.ts` looks for the quotation word for word in the passage. A paragraph is removed when the quotation is not there, when it names a school or teacher without quoting them, when a comparison quotes fewer than two schools, when it mentions a verse number the model was not given, or when it contains a Sanskrit line that is not in the texts.
3. **AI translation, not from a book**: Hindi, only when the question is in Hindi and no Hindi translation is in the library.

A verse number that does not exist, or a text that is not loaded, is answered by the program without asking a model. Without an AI service, or when its free allowance is used up, the best matching verses are shown without an explanation.

The check proves that a quotation is real and comes from the named school. It cannot prove that the paragraph interprets it well. That is what the benchmark and human review are for.

## Texts

| Work | What can be asked |
| --- | --- |
| Bhagavad Gita | Sanskrit, Swarupananda 1909, Shankara's commentary 1901 |
| Isha, Kena, Katha Upanishad | Müller 1879/1884, comments by Paramananda 1919 |
| Prashna, Mundaka, Chandogya Upanishad | Müller 1879/1884 |
| Yoga Sutras | Sanskrit, Vivekananda 1896 (without 4.16), comments by Johnston 1912 |
| Brahma Sutras | Thibaut 1890/1904, commentaries of Ramanuja (whole) and Shankara (1.1 to 2.2 only) |
| Ramayana of Valmiki | Griffith 1870-1874, books 1 to 6, some cantos left out by him |

The translators all died before 1941, and the English books come from Project Gutenberg and English Wikisource.

Numbers: a work counts verses in one step (Isha 5), two (Gita 2.47) or three (Chandogya 6.8.7); `chapters` in the catalogue records the shape, and a book whose verses come out differently is refused. The Brahma Sutras use Ramanuja's count. Shankara's comments keep his own numbers and are placed at the sutra with the same words; nine have no counterpart there and stand with the one before.

`lib/server/scripture/catalog.ts` lists sources, works and editions. Each edition names its files by address and SHA-256; a file that changed at its source is refused. To add a text, add an entry (and a reader in `connectors/` for a new format), then run:

```
pnpm staging scripture sync      # local test database
pnpm scripture sync              # the database in .env.local: this is the live one
```

`sync` can be repeated and continues after a stop. Unchanged passages keep their vectors. An edition that lost more than a tenth of its passages is refused (`--force` overrides). An edition starts as *administrators only* unless the catalogue says `public: true`; afterwards only an administrator changes that.

The Sanskrit commentaries of Shankara, Ramanuja, Madhva, the Vallabha school and Abhinavagupta wait as *administrators only*: the works are centuries old, but this electronic copy probably comes from the Gita Supersite of IIT Kanpur, whose permission is not shown.

Known limits of the loaded texts: the 1901 book is read from a scan, so it has some reading errors, and where a verse number was unreadable the text is cited with the verse before it (28 notes in `/admin/scripture`). One verse of chapter 1 has no translation in the 1909 file.

## Quality

`pnpm staging scripture eval` runs `test/support/scripture-questions.json`; `--answers` also asks the model and checks every quotation against the database. Measured on 2026-12-24 with word search only (no embeddings, no model): the right verse is among the first ten for 24 of 26 questions, and first for 23. The two misses are questions whose words differ from the translation.

Measured on 2026-12-24 with Cloudflare (gemma-4-26b, bge-m3, reranker mixed with the search order), 35 questions:

- Right verse in the first ten: 31 of 31; first: 28 of 31.
- Answered: 30 of 31. The miss is `compare-1` (Advaita beside Vishishtadvaita), which wrongly ended as "not found".
- Refused when the texts hold no answer: 4 of 4.
- Quotations identical to the source: 96 of 96; a school named without its own words: 0.

The checks prove that quotations are genuine, not that every explanation is right; no scholar has reviewed the answers.

Measured on 2026-12-24 for the nine texts added after the Gita, 24 questions:

- Right verse in the first ten: 20 of 21; first: 15 of 21. The miss is `ramayana-3` (Jatayu's fight), found at place 22.
- Answered: 21 of 21. Refused when the texts hold no answer: 3 of 3.
- Quotations identical to the source: 49 of 49; schools mixed: 0.

Two small changes came after this measurement (authors without a school, and an empty "not found" line). They have unit tests; the repeat with the model stopped because the day's free Cloudflare allowance was used up.

## Setup

It uses the AI settings, limits, answer cache and free-allowance guard of Book AI Chat ([book-chat.md](book-chat.md)). Order for going live: back up, apply `20270106100000_book_library_sync.sql` and then `20270108100000_scripture.sql`, deploy, run `pnpm scripture sync`. The code needs the second migration: without it Book AI Chat cannot open old conversations.

The local test database, with all ten scriptures and the 15 books, takes 198 MB, 97 MB of it for the books. The free Supabase plan has 500 MB for everything.

## Answer quality (2026-12-25)

- **Shape:** plain answer first, a short explanation, then at most two schools (more when comparing), one or two verses. One source per passage. Greetings and "how many verses" are answered without the model.
- **Opponents' words:** commentaries first state a rival view and then refute it. `lib/scripture/voices.ts` finds these stretches by phrase, and by hand-read part numbers for the longest debates. Passages that are mostly an opponent's never reach the model, and a quotation from such a stretch is refused. If an edition's text is split differently, the part numbers in `DEBATES` must be read again.
- **Second reading:** after the quotation check the model compares each paragraph with its passages (`check` in `llm.ts`). Paragraphs that are not confirmed are dropped. This is one more model call per answer.
- **Comparisons** search each school separately.
- **Measured:** about 30 real questions on staging. The Brahma Sutra questions on soul and Brahman and on the reality of the world were wrong before `voices.ts` and **have not been asked again since**: the free daily allowance had run out.
- **Sanskrit** is only loaded for the Bhagavad Gita and the Yoga Sutras. No Veda or Purana text is loaded.
