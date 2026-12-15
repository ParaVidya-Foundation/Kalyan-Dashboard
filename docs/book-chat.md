# Book AI Chat

Answers questions on `/education/chat` from the text of uploaded books, with the book, chapter and
page of every quote. If the books do not answer, it says so.

## How it works

```
file → text per page (OCR for scans) → clean → chapters → passages → vectors + words → Postgres
question → limits → cache → search → (rewrite, search again if weak) → answer → check quotes → save
```

| Part | Where |
| --- | --- |
| Schema, search, job queue, limits | `supabase/migrations/20261214100000_book_library.sql` |
| Reading files (PDF, EPUB, DOCX, TXT), OCR, background worker | `lib/server/books/ingest/` |
| Cleaning, chapters, passages, keywords, quote checking (pure) | `lib/books/` |
| Question to answer | `lib/server/books/chat.ts`, prompts in `llm.ts` |
| Model providers | `lib/server/books/providers/` |
| APIs | `app/api/books/*`, `app/api/admin/books/*` (admins with two-step sign-in) |
| Commands | `scripts/books.ts`, `scripts/staging.ts` |

**Hallucination control.** The model sees only retrieved passages and must quote them word for word.
A program then looks up each quote in its passage; a paragraph without a genuine quote is removed,
and an answer with none left becomes "not in the books". Book and page come from the database,
never from the model. This proves that a quote is real, not that the sentence beside it reads the
quote correctly, so test with `eval` before changing models.

**Search** merges vector similarity with keywords weighted by rarity. Keywords ignore accents and
the final "a" of Sanskrit words (Yog, Yoga), and match "seventh" with "7th" and "colour" with
"color". `BOOK_EMBED_PROVIDER=none` uses keywords alone.

**Chapters and pages of scans.** OCR misreads headings and numbers, so both are cross-checked. A
chapter number out of order is not shown, and a missed heading gives a range ("CHAPTER V–VI"). A
printed page number needs the agreement of nearby pages; without it the citation says "file page".

**Isolation.** Book tables are closed to browsers. Conversations are read and written with the
signed-in user's id, and limits are counted in the database before any AI call.

## Providers

The language model and the embedding model are chosen separately, by environment variables only.

| Variable | Values |
| --- | --- |
| `BOOK_LLM_PROVIDER`, `BOOK_LLM_MODEL` | `anthropic` (claude-opus-5-5, default), `qwen` (qwen3.8-flash), `ollama` (qwen3:4b) |
| `BOOK_EMBED_PROVIDER`, `BOOK_EMBED_MODEL` | `none` (default), `qwen` (text-embedding-v4), `ollama` (bge-m3) |
| `ANTHROPIC_API_KEY`; `QWEN_API_KEY` + `QWEN_BASE_URL`; `OLLAMA_BASE_URL` | Server only. Qwen's address must be on aliyuncs.com |
| `BOOK_AI_TOKEN_BUDGET` | Stop calling a model after this many tokens in total; 0 = no limit |
| `BOOK_CHAT_PER_MINUTE`, `_PER_DAY`, `_SITE_PER_DAY` | 6, 40 per person; 500 for the site |

- A wrong value stops the chat with an error instead of falling back to another provider.
- **Changing the embedding model means processing the books again** (upload a new file version or
  queue it again). Until then those books are found by keywords only; vectors of different models
  are never compared. Embeddings must have 1024 numbers.
- `levels` in each embedding adapter (similarity that counts as strong or weak) are starting
  values. Calibrate them with `eval`.
- Every call writes a row to `book_ai_usage`: tokens, time and outcome, never text or person. See
  `pnpm books usage`. The budget is checked before each call, so calls already running can pass it
  slightly. It is a second safety net, not a billing limit.

## Staging on this computer

Costs nothing. It has its own database, files, accounts, port and settings, and refuses to start if
a credential is the same as one in `.env.local`. Its data is in `.staging/`; delete that folder to
start over.

1. Copy `.env.staging.example` to `.env.staging.local`.
2. Choose a provider:
   - **Qwen free quota.** In Alibaba Cloud Model Studio, **Singapore** region, check that
     `qwen3.8-flash` and `text-embedding-v4` show a free quota (usually 1,000,000 tokens each, for
     90 days). On the Free quota page turn on **Free Quota Only** for both; it is off by default,
     and without it extra usage is billed. Then put an API key and the workspace address in the file.
     Book passages and questions are sent to Alibaba Cloud.
   - **Ollama.** Install it, then `ollama pull qwen3:4b` and `ollama pull bge-m3` (about 4 GB).
     Private, but slow without a graphics card.
3. `pnpm staging db` and leave it running.
4. `pnpm staging check` calls each model once.
5. Add a book, then `pnpm staging books work` and `pnpm staging books publish <slug>`.
6. `pnpm staging dev` opens the app on http://localhost:3003. `pnpm staging db` prints the accounts.

For online staging, create a **second** Supabase project, apply the migrations, and set its values and
the staging provider for Vercel's *Preview* environment only. Production variables stay untouched.

## Managing books

```
pnpm books add book.pdf --slug my-book --title "..." --author "..." --rights "permission from ..."
pnpm books work        # run on a computer, not on Vercel: OCR takes minutes
pnpm books publish my-book
pnpm books search "..."      pnpm books ask "..."
pnpm books eval test/support/bphs-questions.json --answers
```

Use `pnpm staging books ...` for staging. A stopped job continues where it was, without reading or
embedding finished parts again. Only upload books you may use this way; `--rights` records why.
For an old book, prefer the plain scan to an automatic EPUB, which has no page numbers to cite. The
text layer of a "searchable" PDF is used as it is, and can be worse than our own OCR.
"Page 12" is the number printed in the book; "file page 12" is the position in the file, used when
no printed number was found.

## Measured on 2026-12-14

*Brihat Parashara Hora Shastra*, 211 pages: 556 passages, all with a chapter, in 15 to 18 s.
Sixteen answerable questions in `test/support/bphs-questions.json`, keywords only: right page first
for 13, among the ten passages the model sees for 15. The questions were written by the developer
after reading the pages, so expect less from real readers.

*Brihat Jataka*, tr. N. Chidambaram Iyer (1885), from archive.org (`brihatjatakavar00iyergoog`),
305 pages, keywords only, 22 answerable questions in `test/support/brihat-jataka-questions.json`,
written before any search was run:

| File | Time | Right page first | In the ten passages |
| --- | --- | --- | --- |
| Plain scan, read by our OCR (286 pages, 85% confidence) | 194 s | 9 | 18 |
| Same scan with archive.org's text layer | 24 s | 11 | 21 |
| archive.org EPUB | 1 s | no pages to measure | |

The plain scan still gives cleaner quotes, chapters and page numbers. Two of its four misses were
traced: an OCR error ("Hors" for "Hora") and other words for the same thing ("12 sorts", "twelve
kinds"), which embeddings should help with. Keyword rules were improved after a first run, so expect less from
new questions.

Printed page numbers of the two PDFs, read separately, agree on 262 pages and differ on 2; on both
the plain scan is right. Chapter titles of the scan contain OCR errors ("Yooss" for "Yogas").

Search time in the local WebAssembly database (a real server should be faster; not measured):

| Passages | Time |
| --- | --- |
| 5,000 (about 10 books) | 0.35 s |
| 20,000 (about 40 books) | 1.1 s |

Add an HNSW index on `book_chunks.embedding` if search on the live database takes over 0.5 s.

**Not yet tested:** answers by a real language model, search with real embeddings, the migration on
the hosted Supabase project, and OCR of anything but English.

## Going live

1. Apply `20261214100000_book_library.sql` to the Supabase project.
2. Choose the production provider and set its variables in Vercel, *Production* only. Anthropic and
   Qwen beyond the free quota are paid. Do not use Free Quota Only in production: the chat stops
   when the quota is used up.
3. Set the same variables in `.env.local` on the computer that processes books.
4. Add, process and publish the books.
5. Run `pnpm books eval` with questions about those books, with `--answers`, before announcing it.
