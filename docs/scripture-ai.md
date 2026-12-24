# Scripture AI

Answers questions about Hindu scriptures from texts whose verses, translators and licences are known. Stage 1 holds the Bhagavad Gita. The plan for the other texts is in [scripture-ai-proposal.md](scripture-ai-proposal.md); the public page `/scripture/library` lists every planned text with what is missing.

| Page | For |
| --- | --- |
| `/scripture` | Questions, with history and saved answers (sign-in needed to ask) |
| `/scripture/library` | Catalogue, editions, gaps, sources and licences |
| `/scripture/bhagavad-gita/2` | Reading a chapter; commentaries open under each verse. Works without AI |
| `/admin/scripture` | Rights, import notes, who may see an edition, search test. Needs `books.manage` and two-step sign-in |

## What an answer consists of

Every layer has its own label, and only one is written by a model:

1. **Original scripture**, **translation** and **traditional commentary** are printed from the database.
2. **AI explanation**: paragraphs that each carry at least one quotation. `lib/scripture/grounding.ts` looks for the quotation word for word in the passage. A paragraph is removed when the quotation is not there, when it names a school or teacher without quoting them, when a comparison quotes fewer than two schools, when it mentions a verse number the model was not given, or when it contains a Sanskrit line that is not in the texts.
3. **AI translation, not from a book**: Hindi, only when the question is in Hindi and no Hindi translation is in the library.

A verse number that does not exist, or a text that is not loaded, is answered by the program without asking a model. Without an AI service, or when its free allowance is used up, the best matching verses are shown without an explanation.

The check proves that a quotation is real and comes from the named school. It cannot prove that the paragraph interprets it well. That is what the benchmark and human review are for.

## Texts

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

## Setup

It uses the AI settings, limits, answer cache and free-allowance guard of Book AI Chat ([book-chat.md](book-chat.md)). Order for going live: back up, apply `20270106100000_book_library_sync.sql` and then `20270108100000_scripture.sql`, deploy, run `pnpm scripture sync`. The code needs the second migration: without it Book AI Chat cannot open old conversations.

The Gita takes about 15 MB without vectors and an estimated 25 MB with them. The free Supabase plan has 500 MB for everything.
