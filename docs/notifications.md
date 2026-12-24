# Notification Centre

Calendar notices, personal astrology, reminders and account security, in the bell and the history (`/notifications`)
that papers, follows and projects already use. Notices are shown in the app only: there is no e-mail and no push.

## How a notice comes about

1. **Planning** (`lib/notices/plan.ts`, pure). Works out one person's next three days from their choices, place and own
   birth details. The same input always gives the same notices with the same keys.
2. **Storing** (`notices_store`, server key only). One notice per person and key, ever. Delivered keys stay for two
   months after they expire. A plan made before the choices or birth details changed is refused (`revision`).
3. **Delivery** (`private.notices_deliver()` in the database). Moves what is due into `research_notifications`, which
   rings the bell through the existing live stream. Rows being delivered by somebody else are skipped.

Planning runs when the bell asks for news (`GET /api/notifications`) and the last plan is older than 20 hours, and after
every change of settings. Nothing plans for people who are away: notices are seen in the app only, so they are
worked out when somebody comes back, and those that are no longer of use never appear. This is also why no job on the
server reads everybody's birth details. If e-mail or push is ever added, a scheduled planner is needed.

Delivery runs every minute through `pg_cron` where the project has it (the migration switches it on), and in any case
for a person when their bell asks. No secret or scheduler outside the database is involved.

## What is sent, and how often

| Notice | When | Priority |
| --- | --- | --- |
| Daily summary: special days, Panchang, good hours, Rahu Kalam, a new Pratyantardasha | at the chosen hour | normal |
| Big festivals and Ekadashis | 18:00 the evening before | low |
| Birthday | in the morning | high |
| Mahadasha / Antardasha | 30 / 7 days before, and on the day | high |
| Saturn, Jupiter, Rahu and Ketu change signs, Sade Sati | 3 days before | normal |
| Rahu Kalam (off at first) | 15 minutes before | low |
| Own reminders, chosen Muhurtas | when asked for | high |
| New browser, changed password or address | at once | high |

Quiet hours (22:00 to 07:00 at first): a notice waits for their end, comes just before them if that would be too late, or
is left out. Own reminders and account security are not held back. At most 2, 4 or 8 planned notices a day, the
important ones first. A new summary replaces yesterday's while that is unread.

## Astronomy and tradition

Every line is marked `sky` (measured, or fixed by a calendar) or `tradition`, and shown under that heading. Times are for
the reader's place (their place of birth until they choose another, and New Delhi, said in the notice, when neither is known) and are written in that place's time zone.

- **Panchang**: `lib/astro/day.ts`. **Good hours**: `lib/astro/muhurta.ts`; joining the traditional factors into one
  grade is Kalyan's own rule.
- **Festivals**: `lib/astro/festivals.ts` works out Tithi, month and the rule for the day (sunrise, noon, dusk, midnight,
  moonrise). Tested against Drik Panchang's dates for New Delhi: 70 festival dates and 49 Ekadashis of 2026 and 2027, and the
  Purnimas and Amavasyas of 2027. Regions and traditions (Smarta, Vaishnava, solar calendars) keep some days differently.
- **Public holidays**: `lib/astro/holidays.ts`. A list, not a calculation. **Once a year, add the new order of the
  Department of Personnel and Training**; years without one show the three national holidays only.

## Privacy

Tables `notice_preferences`, `notice_queue` and `reminders` have Row-Level Security and no grants at all; people reach
their own rows through functions, admins not at all. Birth details are read as the person themself, and only with their
consent. Withdrawing it deletes the plan and every calendar and personal notice. Reminders and settings are part of
"Download my data", and everything goes with the account. Browsers are remembered as "Chrome, Windows", without address.

## Going live

Apply `supabase/migrations/20270104100000_notices.sql` before the code. Until then the bell works as before and the new
settings stay hidden. Check afterwards: `select jobname, schedule, active from cron.job;`

Tests: `lib/astro/__tests__/festivals.test.ts`, `lib/notices/__tests__`, `lib/server/__tests__/notices.test.ts`,
`e2e/notices.spec.ts`.
