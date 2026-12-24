# Vedic Astrology Library

A searchable reference of Jyotisha terms inside Education, at `/education/library`. Every term can be explained in two steps: a short **infotip** on hover, tap or keyboard focus, and a full **entry page** at `/education/library/<slug>`.

Status (2026-12-24): the first version (229 entries) has been live since 2026-12-18. The expansion to 678 entries described here is in the working tree, not committed. No entry has been reviewed by an astrologer yet.

## What is in it

678 entries in 24 categories:

| Category | Entries | Category | Entries | Category | Entries |
|---|---|---|---|---|---|
| Foundations | 25 | Vargas | 23 | Prediction | 31 |
| Planets (Grahas) | 31 | Strength | 43 | Tajika and annual charts | 26 |
| Signs (Rashis) | 24 | Yogas | 124 | Prashna | 10 |
| Houses (Bhavas) | 30 | Doshas | 5 | Jaimini | 21 |
| Nakshatras | 31 | Dashas | 41 | KP system | 7 |
| Dignity and relationships | 14 | Panchang | 77 | Remedies | 9 |
| Aspects | 5 | Muhurta | 32 | Classical texts | 20 |
| Karakas | 14 | Matching | 17 | Sanskrit terms | 18 |

The 9 grahas, 12 rashis, 12 houses, 27 nakshatras and 16 vargas are generated from `lib/astro/constants.ts`, so the library and the chart engine can't disagree on lords, padas or division sizes. A test checks this, and also that Rahu Kalam and similar tables match `lib/astro/day.ts`.


## Files

| Path | What it is |
|---|---|
| `lib/library/types.ts` | Categories, levels, statuses, reference kinds, and the zod `entrySchema` |
| `lib/library/sources.ts` | The bibliography. Entries cite a source id, never free text |
| `lib/library/content/*.ts` | The entries. `families.ts` is generated from the engine. By hand: `core.ts`, `techniques.ts`, `time.ts`, `yogas.ts`, `points.ts` (sub-planets, special lagnas, padas, longevity), `strengths.ts`, `dashas.ts`, `almanac.ts` (tithis, nitya yogas, karanas, muhurta), `predictive.ts` (transits, Tajika, prashna, KP, matching, remedies), `vocabulary.ts` |
| `lib/library/content/enrich/` | Corrections and additions laid over entries written elsewhere: `core.ts`, `families.ts`, and `aliases.ts` (names taken from a general entry because a specific one owns them) |
| `lib/library/index.ts` | Validates all entries at import and builds the lookup tables. Also: link parsing, backlinks, `mergeOverrides`, `fold` |
| `lib/library/search.ts` | Search, filters and ranking |
| `lib/library/infotip.ts` | Infotip state (pure reducer) and placement (pure function) |
| `lib/library/autolink.ts` | Finds entry terms and aliases in plain text so they become infotips without `[[…]]` markup |
| `lib/library/slugs.ts` | Small, import-free maps from planet, sign and nakshatra names to slugs, for use outside the library |
| `lib/library/i18n/*.json` | Translated `english` and `short` text per entry, one file per language, loaded only when that language is chosen |
| `lib/library/store.ts` | Bookmarks and recently viewed, in this browser only (`kalyan-library`) |
| `lib/server/library.ts` | Server side: editor permission check, published overrides, edits, revisions, audit log |
| `app/api/library` | `GET`: published database overrides, cached 5 minutes |
| `app/api/admin/library` | `GET` rows or revisions, `POST` an edit. 404 unless the user is a library editor |
| `app/education/library/**` | Index, entry pages (statically generated) and the editor at `/admin` |
| `components/education/library/` | `Term`, `RichText`, `EntryArticle`, `LibraryShell` (sidebar and mobile drawer), `LibraryBrowser`, `LibraryAdmin`, `LibraryTeaser`, badges, `LibraryProvider`, `library-ctx` (lazy loading) |
| `supabase/migrations/20261217100000_knowledge_library.sql` | The two library tables and the `library.manage` permission |

## The entry schema

Required: `slug`, `term`, `english`, `category`, `level` (beginner, intermediate, advanced), `status`, `short` (at most 240 characters, no links), `meaning`.

Optional: `devanagari`, `iast`, `aliases` and `tags` (both searched), `etymology`, `derivation` (how it is calculated), `application`, `examples`, `rules` (conditions, one per line), `schools` (a named school and its view), `traditions` (other notes on differences), `caution`, `related` (slugs), `references`, `tool` (a link into the app, such as `/charts/d9`), and `facts` (label and value pairs for the "At a glance" table).

`status`:

- `draft`: written from standard references and not yet checked by an astrologer. Every entry is a draft today.
- `uncertain`: sources disagree, or the rule is known only from later or modern authors. The entry must say why in `traditions` or `caution`, and the page shows a warning box.
- `reviewed`: checked by a named reviewer. No entry has this yet, and a test stops anyone from adding it without going through the editor.

References: `{ source, kind, chapter?, verse?, note?, checked }`. `kind` is one of classical, commentary, modern or tradition, and the page keeps these apart. `checked` means the chapter, and the verse where one is given, was compared with a copy of the edition named in `sources.ts`; unchecked locators are shown as "locator not yet checked". 1,156 of 1,530 references are checked. Use the helpers in `content/helpers.ts`: `bphs()`, `at()`, `rao()`, `charak()` and `raman300()` make checked references, `ref()` and `modern()` unchecked ones. Only use the first group after opening the book. The scans of older books are hard to read in places, so a second look by a person is still worth having.

## Links between entries

In any text field, `[[slug]]` links to an entry using its term, and `[[slug|label]]` uses your own words. On the page each link becomes a `Term`: hover, tap or focus shows the infotip, and "Show more" opens the entry. An entry never links to itself.

Plain text is also linked automatically (`autoLink`): an entry's term, or an alias of four letters or more, becomes a `Term` the first time it appears in a field. Generic words (sign, planet, strength, tara, nadi…) and short capitalised abbreviations are skipped, and a name shared by two entries goes to the entry whose own term it is, or to neither. Text already linked with `[[…]]` keeps its link. The page also lists "Related terms" and "Mentioned in" (backlinks, worked out automatically).

Every name has one owner: a test fails if an alias is another entry's term or is shared by two entries.

Tests also fail on: a link or `related` slug that doesn't exist, an entry nothing links to, a duplicate slug, an unknown source id, a `short` with a link in it, an uncertain entry with no explanation, and a `tool` link to a page that doesn't exist.

## Using `Term` elsewhere

```tsx
import { Term } from "@/components/education/library/term"
<Term slug="vimshottari" />            // shows the entry's term
<Term slug="navamsha">D9</Term>        // your own label
```

The tip is portalled to `<body>`, is at most 320px wide, is kept on screen, and opens above the term only when there is no room below. Mouse, pen and trackpad: open on hover, close on leave. Touch: tap opens and pins it, a tap outside or Escape closes it. Keyboard: focus opens it, Escape closes it. `Term` needs a `LibraryProvider` above it only if database overrides should be shown; without one it loads the built-in entries on first hover, focus or tap (`useLazyLibrary`), so pages outside the library don't carry them in their first download.

Used now in the dashboard key facts (Lagna, Rashi, nakshatras, dasha, tithi, yoga, Mangal dosha, ayanamsa), the birth details card, and the match report (each koota, the signs, grahas and nakshatras in it, and the doshas).

## Layout

`/education/library` has a sidebar: jump-to-term search, All entries, Bookmarks, Recently viewed, the 24 topics with counts, and the last entries opened. On phones it is a drawer opened from the "Topics" bar. Entry pages have a reading-progress bar and an "On this page" list on wide screens. The editor at `/admin` has no sidebar.

## Search

Search runs in the browser over terms, aliases, Devanagari, IAST, English names, tags and the short text. Accents are removed and common spelling variants are folded together (sh/s, aspirate h, w/v, aa/a, ee/i, doubled letters), so "navamsa", "Navāṁśa" and "navamsha" match. Small typos are allowed. Filters: category, level, status, first letter, and the All, Bookmarks and Recent views. All filters live in the URL, so a filtered list can be shared. `/` focuses the search box.

## Editing (admin)

Two layers:

1. **The repository** (`lib/library/content`) is the main source. Changes go through git and the tests above.
2. **The database** (`library_entries`) holds edits made in the browser. A published row replaces the entry with the same slug, adds a new one, or hides it. Pages fetch published rows from `/api/library` and merge them in the browser.

The editor is at `/education/library/admin`. It needs the `library.manage` permission, which the migration gives to `admin` and `super_admin`. It has a JSON editor with live schema checks and a warning for broken links, a preview, and these actions: save draft, publish (blocked while links are broken), hide, unhide, revert (delete the row so the repository's version shows again), and a revision history with "Load". Every action writes a revision row and an `audit_logs` row (`library.draft`, `library.publish` and so on).

Both tables are service_role only, with RLS on and no policies, so nothing is readable with the anon key. Reads go through the two API routes.

Until the migration is applied, the library works from the repository alone: `/api/library` returns an empty list and the editor says editing is unavailable.

To apply it: run `supabase/migrations/20261217100000_knowledge_library.sql` in the Supabase SQL editor, or `supabase db push`.

## Editorial rules

- Never invent a Sanskrit derivation, a verse or chapter, or an astrological rule. If unsure, leave the field out or mark the entry `uncertain` and say why.
- Keep the classical rule, later commentary, living tradition and modern practice apart: use `traditions` and the reference `kind`.
- Etymology should follow Monier-Williams (`mw`) or a named grammar.
- Kalyan's own choices (Lahiri ayanamsa, whole-sign houses, mean or true nodes, and so on) are cited to `kalyan-conventions` (see [astro-conventions.md](astro-conventions.md)), not to a classic.
- Write the `short` text so it makes sense on its own in a 320px tip.
- Don't copy text from commercial software or copyrighted translations. Paraphrase and cite.

## Languages

All library UI text, topic names, levels and statuses are in the five locales (written through `tr()`, which the catalogue test extracts and checks). Entry text: the `english` gloss and `short` summary of 61 core entries (grahas, rashis, lagna, nakshatra, dasha, Panchang, the kootas and doshas, and others) are translated in `lib/library/i18n/*.json`; tips and the entry page show them, with a note that the full entry below is in English. Everything else in an entry stays English. The translations are machine-quality drafts and have not been reviewed by a native speaker or an astrologer. To add more, edit the batch files in the notes folder (`i18n-tools/entries/*.txt`, `slug|field|hi|bn|mr|te|ta`) and run `entries/build.py` from the repo root; a test checks every key is a real slug and every value is in the language's own script. See [i18n.md](i18n.md).

## Not done yet

- Review by an astrologer, and checking the remaining 374 references.
- An end-to-end test of the editor against a real database.
- Translations of the full entries, and of the summaries beyond the 61 core ones; review of the existing translations.
- Infotips in more parts of the app (planet tables, divisional charts, chat answers).
