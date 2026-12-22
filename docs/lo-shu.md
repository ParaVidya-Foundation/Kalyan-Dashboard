# Lo Shu grid

`/numerology/lo-shu-grid` turns a date of birth into a 3 × 3 grid and a written report. Rules only: no AI, no chance.
The same date, method and content always give the same report.

## Where things are

| Part | File |
|---|---|
| Calculation (date check, grid, Driver, Conductor, lines) | `lib/numerology/lo-shu.ts` |
| Content schemas, and how an editor's change replaces a built-in item | `lib/numerology/types.ts` |
| Built-in content and its version | `lib/numerology/content/` |
| Report builder | `lib/numerology/report.ts` |
| PDF (made in the browser with pdf-lib, MIT) | `lib/numerology/pdf.ts` |
| Server: published content, saved reports, sharing, editors | `lib/server/numerology.ts` |
| Pages and parts | `app/numerology`, `app/admin/numerology`, `components/numerology` |
| Database | `supabase/migrations/20261224100000_numerology.sql` |

## The two methods

1. **Date of birth only** (`date-only`, the default): the non-zero digits of DDMMYYYY. Stated by numerologist.in.
2. **Date of birth with Driver and Conductor** (`with-driver-conductor`): the same, then the Driver once and the Conductor
   once, also for single-digit days. This is what magicofnumbers.in's calculator does (checked with 05/06/1995 on 22 December 2026).

Every report names its method, the method's version, its rules and the working. Methods are never mixed. A published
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

- The browser calculates. The date is sent only when a signed-in person saves a report; the server then checks the date and
  calculates the report itself. It is never in an address or a log.
- Saved reports are readable and deletable by their owner only (Row-Level Security); there is no admin access. At most 50 each.
- A share link exists only after the owner asks for it. By default the shared copy has no date and no working, but the grid's
  digits come from the date, and the page says so. Stopping makes the link useless; sharing again makes a new one.
- "Use my saved birth details" reads the account's own chart only when pressed.

## Editing

`/admin/numerology`, for accounts with `numerology.manage` (admin, super_admin). Change an item, preview it in a real report, save a
draft or publish. Every save is kept in the history. Readers get a change within about five minutes. Saved reports are stored
whole, so they stay as they were; "Recalculate with the current text" makes a new one. Before the migration is applied, the
calculator works with the built-in content, and saving says that it isn't available.

## Tests

`npx vitest run lib/numerology lib/server/__tests__/numerology.test.ts`
