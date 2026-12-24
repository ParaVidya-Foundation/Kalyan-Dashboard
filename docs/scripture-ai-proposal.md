# Kalyan Scripture AI: audit, sources and architecture

Proposal of 24 December 2026. Nothing here is built yet; it waits for approval.
"Checked" means the source itself was opened that day. Licence notes are a careful reading, not legal advice.

## 1. Short version

- **Extend the existing book engine; do not build a second one.** It already has the job queue, hybrid
  search, word-for-word quote checking, usage limits and an admin page.
- **Use five open sources first.** They give the Sanskrit of the Vedas, Gita, epics, most Puranas,
  Upanishads and Darshana sutras, with licences that allow storing the text.
- **A real three-school comparison is possible for free** on the Brahma Sutras (Shankara, Ramanuja,
  Madhva), in public-domain English translations.
- **Free limits are the main constraint:** roughly 50,000 passages in the database and roughly 100
  answers a day. "Millions of passages" cannot be free.
- **Hindi is the biggest gap.** No openly licensed Hindi translation of a whole scripture was found.

## 2. What exists today

| Need | Already in Kalyan | Work left |
| --- | --- | --- |
| Queue, retry, resume, incremental sync | `book_ingestions`, `ingest/worker.ts`, `ingest/sync.ts` | A verse importer beside the file reader |
| Hybrid search, reranking | `book_search`, `halfvec(1024)` with bge-m3, which handles Hindi and English | Sanskrit words: the word index uses English rules only |
| No invented quotes | `lib/books/grounding.ts` checks each quote against its passage | Also check verse numbers, commentator and translator |
| Subjects, public and administrators-only | Yes | Text, tradition, language and edition filters |
| Conversations, limits, cache, usage | Yes, closed to browsers | Saved answers |
| Admin page | `/admin/books` | Catalogue, connectors, coverage, quality tests |
| Sign-in, roles, two-step sign-in | Yes | Nothing |
| Streaming answers | No: an answer is sent after its quotes are checked | See section 6 |
| Dark theme | The switch exists but the site is fixed to light | New pages can support both |

The new engine tables are **not yet in the live database**, and real AI answers have not been tested.
Scripture AI depends on both. `/ai/chat` is a separate chart assistant and stays as it is.

## 3. The four sources you named

| Source | What it is | Verdict |
| --- | --- | --- |
| **Vedic Scriptures API** | Free JSON API, **Bhagavad Gita only**. No key. Works (checked) | **Do not store its translations.** It includes modern copyrighted commentaries, and its maintainer wrote that no written permission was asked for. Its server code is GPL-3.0. The same Sanskrit is in a cleaner source |
| **ART Hinduism datasets** | No dataset with this name was found. A similar one, `hinduism-scriptures-complete` on Hugging Face, holds over 175,000 files | **Reject.** It is labelled CC0, but it repacks collections such as GRETIL and Muktabodha that have their own, stricter terms. Please send a link if you meant another |
| **Viśvarūpa** | Real: 9 texts, 138,214 verse addresses, links between verses. Graph data CC BY 4.0, code MIT | **Use for cross-references.** Its first server is switched off ("Payment required"), its mirror works. It is one month old, so import a fixed copy and do not depend on it live |
| **SanatanIQ API** | Real: Gita, Rigveda, Samaveda, Upanishads, Puranas. Free plan 1,000 calls a day, key given by email | **Optional, later.** Its terms page for developers was not found, some of its text is written with AI, and the company runs a similar app. Useful to compare against, not as the source of truth |

## 4. Sources I recommend

| Source | Gives | Licence (checked) | Use |
| --- | --- | --- | --- |
| **Sanskrit Wikisource** | Largest open collection; see the coverage table | CC BY-SA 4.0 | Main Sanskrit source. Limits automated reading strictly: import slowly, once |
| **gita/gita** | Complete Gita with verse numbers | Unlicense | Sanskrit. Its translations need checking one by one |
| **SARIT** | Scholarly editions: Mahabharata, Manusmriti, Brahma Purana, Yogashastra and others | CC BY-SA 3.0 in the four files checked | Second edition for comparison |
| **Digital Corpus of Sanskrit** | Sanskrit with grammar and dictionary forms | CC BY 4.0 | Finding word forms and spellings |
| **Internet Archive** | Scans of old translations and commentaries | Depends on the book | Read with the OCR we have |
| **Viśvarūpa** | Cross-references | CC BY 4.0 | Related verses |

**Link only, never store:** GRETIL (the two texts opened are CC BY-**NC**-SA, which forbids commercial use), VedaWeb
(partly NC), TITUS, Muktabodha (all rights reserved), IIT Kanpur Gita Supersite and Valmiki Ramayana,
BORI Critical Edition, Vedic Heritage Portal, WisdomLib and Sanskrit Documents. Kalyan is a business,
so "non-commercial" is not enough. Several of them may give permission if you write to them.

**Avoid:** DharmicData. It is labelled as open (ODbL), but parts come from IIT Kanpur's site, whose
terms do not show that permission.

Share-alike texts (CC BY-SA) can be shown in a commercial app with credit. A changed version of the
text must stay under the same licence, so each text is stored unchanged and with its credit.

## 5. Coverage and gaps

"Pages" are the wiki pages counted on Sanskrit Wikisource. They show that text is there, **not that it is
complete or proofread**; the import would measure that verse by verse.

| Collection | Sanskrit | English, public domain | Traditional commentary | Gap |
| --- | --- | --- | --- | --- |
| Rigveda | 1,052 pages | Griffith (1,040 pages) | Sayana: to check | Hindi |
| Samaveda, Atharvaveda | 806 and 782 pages | Griffith: Atharvaveda partly on Wikisource, Samaveda not | - | Hindi |
| Yajurveda | Shukla 48, Krishna 60, Taittiriya 56 pages | Griffith, Keith: from scans | - | Which recension each page holds |
| Upanishads | Chandogya, Brihadaranyaka, Katha found | Hume 1921, Müller | Shankara, partly | Minor Upanishads: few translations |
| Bhagavad Gita | Complete | Swarupananda 1909, Besant | Shankara, tr. Mahadeva Sastri 1901 | Ramanuja and Madhva in English: not found yet |
| Mahabharata, Ramayana | SARIT; Wikisource not counted | Ganguli; Griffith | - | Critical edition (BORI) not allowed |
| Puranas | 16 counted, for example Bhagavata 391 and Shiva 487 pages | Dutt (Agni, Garuda), Vijnanananda (Devi Bhagavata), others from scans | Few | Skanda, Padma, Varaha not counted; Upapuranas thin |
| Brahma Sutras | 21 pages | Thibaut | **Shankara 1890-96, Ramanuja (SBE 48), Madhva 1904** | - |
| Darshanas | Nyaya 11, Vaisheshika 13, Samkhya 12, Mimamsa 5, Yoga 7 pages | From scans | Partly | Hindi |
| Dharmashastra | Manu 14, Yajnavalkya 50 pages | Bühler; Vidyarnava 1918 | Mitakshara 1918 | - |
| Agama, Tantra | Kamikagama, Tantraloka, Vijnanabhairava, Shiva Sutras | Mahanirvana Tantra 1913 | Few | **Large gap**; most editions are protected |

**Copyright rule.** In India a work is protected until 60 years after its author's death, and a
translation has its own copyright. So each translator's date of death is checked before import, not
just the printing date. Thibaut (d. 1914) and Ganguli (d. 1908) are clear. For others, such as
S. Subba Rau, the date still has to be found, and until then the text stays administrators-only.

**Hindi.** The answer would show the Sanskrit and a named English translation, followed by a Hindi
explanation marked **"AI translation, not from a book"**. Where an old Hindi translation is proven to
be free, it is used instead. Permission from a Hindi publisher would improve the product most.

## 6. Architecture

```
connectors          import (background, resumable)            answer
Wikisource  ┐
gita/gita   │   fetch fixed version → check licence     question (Hindi/English)
SARIT       ├→  → verses with edition and number   →    → add Sanskrit spellings and forms
DCS         │   → find duplicates, compare editions      → search words + meaning → rerank
Archive OCR │   → vectors                                → enough evidence? no: say so
Viśvarūpa   ┘                                            → answer → check every quote and number
```

**A connector is one small file** with four functions: list texts, fetch, split into verses, licence. A new
source needs one new file and one catalogue entry.

**New tables beside the book tables, sharing its queue, search and limits**

| Table | Holds |
| --- | --- |
| `scripture_sources` | Provider, address, licence, credit line, may we store, may we show |
| `scripture_works`, `scripture_editions` | The text; each edition keeps **its own numbering** |
| `scripture_passages` | Address (for example Gita 2.47), Devanagari, roman letters, word index, vector |
| `scripture_renderings` | Translations and commentaries: language, **tradition, commentator, translator**, source, passage |
| `scripture_links` | Related verses, and the same verse in another edition |

**Tradition is recorded data, never the AI's guess.** The model receives commentaries grouped by
school and must answer school by school. A program removes a claim about a school without a quote from
that school's commentary. "Compare" puts Advaita, Vishishtadvaita and Dvaita side by side and shows
"no source available" where there is none.

**Five labelled layers in every answer:** Sanskrit, translation (translator), commentary (school and
author), comparison, AI explanation. The first three are printed **from the database**; the AI only
chooses which passages to show, so it cannot alter a verse or its number. Different readings between
editions are shown, not merged.

**Streaming.** Sources appear at once. The explanation then appears paragraph by paragraph, each only
after its quotes have passed the check.

**Text inside sources is treated as data.** Instructions hidden in it are ignored, it cannot start
actions, and only quotes found word for word are shown.

**If a source is offline,** answers continue, because approved texts are stored. Online lookups are used
only for link-only sources and administrators' checks.

**Pages.** `/scripture` (chat, filters, saved answers), `/scripture/library` (public catalogue with
coverage and gaps), and tabs in the existing admin desk. Light and dark, phone first, reduced motion.

## 7. Costs and limits

| Item | Free allowance | What it means here |
| --- | --- | --- |
| Supabase | 500 MB for the whole site | About 7 KB per scripture passage with its vector (estimate): **50,000-60,000 passages**, less what the site and books use |
| Cloudflare Workers AI | 10,000 neurons a day | About **100 answers a day** for books and scripture together (estimate, to be measured) |
| Same allowance for indexing | shared with answers | 50,000 passages use about two days of it |
| Supabase Pro | not free: listed at $25 a month | 8 GB, about 1 million passages. **Only with your approval** |

Verses of the epics and Puranas would be stored in groups of about five, each verse keeping its
number. Then the Vedas, Gita, Upanishads, both epics, sutras and commentaries should fit in the free
plan. All 18 Puranas probably do not.

## 8. Accuracy tests

About 120 questions with answers checked against a printed or scanned edition, covering every
collection you listed. At least 25 have **no answer** in the library, and 20 compare schools.

| Measure | Needed before launch |
| --- | --- |
| Quoted Sanskrit identical to the source | 100% |
| Verse number, translator and school correct | 100% |
| Right passage among the first ten | 90% |
| Unanswerable questions refused | 95% |
| Schools never mixed | 100% in a manual reading of all 20 |

A knowledgeable person should read a sample, above all the Hindi and the comparisons of schools. I can
check wording and references, not doctrine.

## 9. Order of work

0. Finish the book engine: AI key, real answers tested, your approval for the live database.
1. Tables, three connectors, **Gita with Shankara's commentary**, chat with five layers, first 30 tests.
2. **Brahma Sutras with three schools**, side-by-side comparison, principal Upanishads.
3. Four Vedas, Ramayana, Mahabharata, Darshanas, Dharmashastras.
4. Puranas and Tantras as space allows; admin tabs, quality tests, full test run.

Each stage works by itself and can go live alone. The live database is backed up before each change.

## 10. Decisions needed

1. **Sources:** the list in section 4, leaving out the rejected ones in section 3?
2. **Costs:** stay fully free and accept the limits in section 7? (recommended to start)
3. **Hindi:** allow AI translations into Hindi, clearly marked? (recommended)

## Pages checked

[Vedic Scriptures API](https://github.com/vedicscriptures/bhagavad-gita-api) and its
[copyright discussion](https://github.com/orgs/vedicscriptures/discussions/5) ·
[hinduism-scriptures-complete](https://huggingface.co/datasets/Tanuj32/hinduism-scriptures-complete) ·
[Viśvarūpa](https://github.com/HimanshuMohanty-Git24/visvarupa) ·
[SanatanIQ developers](https://sanataniq.com/developers/) ·
[Sanskrit Wikisource](https://sa.wikisource.org/) · [gita/gita](https://github.com/gita/gita) ·
[SARIT](https://github.com/sarit/SARIT-corpus) · [DCS](https://github.com/OliverHellwig/sanskrit) ·
[GRETIL](https://gretil.sub.uni-goettingen.de/gretil.html) ·
[VedaWeb data](https://github.com/VedaWebProject/vedaweb-data) ·
[DharmicData](https://github.com/bhavykhatri/DharmicData) ·
[Muktabodha](https://muktabodha.org/digital-library/) ·
[Indian Copyright Act, chapter V](https://copyright.gov.in/Copyright_Act_1957/chapter_v.html) ·
[Supabase pricing](https://supabase.com/pricing) ·
[Vedanta Sutras with Madhva, 1904](https://archive.org/details/the-vedanta-sutras-1904) ·
[Gita with Shankara, 1901](https://archive.org/details/the-bhagavad-gita_1901)

Not opened, because they refused automated reading or were not reached: Sanskrit Documents, VedaWeb's
website. WisdomLib, TITUS and IIT Kanpur opened, but no licence allowing reuse was found on the page.
