# Lo Shu grid

`/numerology/lo-shu-grid` turns the date of birth in the reader's account into a 3 × 3 grid, charts and a written report.
Nothing is asked: guests are sent to sign in, and an account without birth details to its profile. Rules only: no AI, no chance.
The same date, method and content always give the same report.

## Where things are

| Part | File |
|---|---|
| Calculation (date check, grid, Driver, Conductor, lines) | `lib/numerology/lo-shu.ts` |
| Content schemas, and how an editor's change replaces a built-in item | `lib/numerology/types.ts` |
| Built-in content and its version | `lib/numerology/content/` |
| Report builder | `lib/numerology/report.ts` |
| Counts behind the charts, for the page and the PDF | `lib/numerology/figures.ts` |
| PDF (made in the browser with pdf-lib and @pdf-lib/fontkit, MIT; its fonts and logo) | `lib/numerology/pdf.ts`, `public/fonts/report` |
| Server: published content, saved reports, sharing, editors | `lib/server/numerology.ts` |
| Pages and parts | `app/numerology`, `app/admin/numerology`, `components/numerology` |
| Database | `supabase/migrations/20261224100000_numerology.sql` |

## The two methods

1. **Date of birth only** (`date-only`): the non-zero digits of DDMMYYYY. Stated by numerologist.in.
2. **Date of birth with Driver and Conductor** (`with-driver-conductor`): the same, then the Driver once and the Conductor
   once, also for single-digit days. This is what magicofnumbers.in's calculator does (checked with 05/06/1995 on 22 December 2026).

The page uses the second method and marks what the Driver and Conductor added, so the grid of the date alone can be read from the
same report. No study shows that either one predicts better. A published
change to what a method adds is refused without a higher version.

Driver (Mulank): the day, reduced to one digit. Conductor (Bhagyank): all eight digits, reduced to one digit.
Example 23/06/1988: digits 2 3 6 1 9 8 8; missing 4 5 7; Driver 5; Conductor 37 → 10 → 1; line 8-1-6 complete.

## The content

- The themes of the numbers and lines are the ones approved for this calculator; the sentences are our own. **No numerologist
  has reviewed them yet.** Other sites were read for the rules and usual themes only; none of their text is used.
- Every block of a report lists the results it rests on (`because`), and a test checks those against the grid.
- Everybody born in the 1900s has 1 and 9 from the year, and everybody born from 2000 on has 2. The text says so where it matters.
- No remedies are included, because none has been checked against a source. Editors can add them; they are shown
  under a notice that they are beliefs. Without any, the section isn't shown.
- Raise `version` in `content/index.ts` whenever built-in wording or rules change.
- The report text is in English; buttons and labels are translated (docs/i18n.md).

## Privacy

- The browser reads the account's own birth date and calculates. The page stores nothing; the reader can download the PDF.
- The page no longer saves or shares reports. The API for it is still there. Reports saved earlier can be deleted in Settings > Your data,
  which also ends their links.
- Saved reports are readable and deletable by their owner only (Row-Level Security); there is no admin access. At most 50 each.
- A share link exists only after the owner asks for it. By default the shared copy has no date and no working, but the grid's
  digits come from the date, and the page says so. Stopping makes the link useless; sharing again makes a new one.

## Editing

`/admin/numerology`, for accounts with `numerology.manage` (admin, super_admin). Change an item, preview it in a real report, save a
draft or publish. Every save is kept in the history. Readers get a change within about five minutes. Reports saved earlier are stored
whole, so they stay as they were. Before the migration is applied, the
calculator works with the built-in content, and saving says that it isn't available.

## Tests

`npx vitest run lib/numerology lib/server/__tests__/numerology.test.ts`
