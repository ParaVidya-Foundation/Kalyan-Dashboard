# Birth time rectification

`/birth-time-rectification` compares the possible birth times of a person with dated life events and shows which times fit the rules of three traditions. It never claims a proven time: when the evidence doesn't separate the times, the answer is "Inconclusive" with several open ranges.

| Part | Where |
|---|---|
| Rules and every number that is a choice | `lib/astro/rectification/rules.ts` (`RULES_VERSION`, `EVENT_RULES`, `SETTINGS`) |
| Sources | `lib/astro/rectification/sources.ts` |
| Search and comparison | `lib/astro/rectification/engine.ts` |
| Placidus cusps, star and sub-lords | `lib/astro/rectification/kp.ts` |
| Chara Karakas, sign aspects, Chara Dasha | `lib/astro/rectification/jaimini.ts` |
| What may be asked | `lib/astro/rectification/schema.ts` |
| Server, storage | `lib/server/rectification.ts`, `app/api/rectification/**`, `supabase/migrations/20270102100000_rectification.sql` |
| Pages | `app/birth-time-rectification/**`, `components/rectification/**` |
| Tests | `lib/astro/__tests__/rectification.test.ts`, `lib/server/__tests__/rectification.test.ts`, `e2e/rectification.spec.ts` |

## How a result is made

1. **The range.** Recorded time ± minutes (up to 12 hours), or two clock times. Local time becomes UTC with the zone's history (summer time, war time), or with an offset typed by the person.
2. **The pieces.** The range is cut to the second wherever something the rules look at changes: the ascendant, the ascendants of the divisional charts used, a planet's sign or divisional sign, a KP cusp's sub-lord, a Chara Dasha length, and each running Dasha on an event date. Inside a piece every time gives the same answers, so one chart per piece is enough. The search looks every 5 to 60 seconds, depending on the width of the range, and halves every gap whose ends differ until the change is located. Two changes that cancel each other out between two looks can be missed; they would last less than a minute.
3. **The questions.** Each event is asked yes-or-no questions (below). An approximate date is asked on several days across its range; the answer is the share of days.
4. **The usual rate.** The same questions are asked for 60 ordinary dates of the same years of life. An event counts only by how much more often its rules are fulfilled than usual. A chart in which a planet "rules everything" therefore gains nothing.
5. **The score.** The weighted mean of these differences, in percentage points. Weight: 1 for an exact day, 0.8 within two weeks, 0.6 within three months, 0.4 for a year, divided by the square root of the number of events of the same area.
6. **Sensitivity.** The comparison is repeated without each event, without each area, and with approximate dates at each end. A window's stability is the share of these comparisons it led. Every window that led at least one is shown.
7. **Chance.** 200 sets of random dates from the same years are searched in the same way. The result shows how many fitted at least as well. The random numbers are seeded by the request: the same question always gives the same answer.

### Support rating

| | Needs |
|---|---|
| Inconclusive | fewer than 3 events or 2 areas, or more than 20 % of the random sets fit as well, or the leading window led under half of the comparisons, or all times fit equally |
| Weak | passes the above |
| Moderate | 5 events, 3 areas, 3 exact days, at most 5 % random, stability 70 % |
| Good | 8 events, 4 areas, 5 exact days, at most 2 % random, stability 85 %, window of at most 10 minutes, and no other chosen method pointing elsewhere |

These limits are our own choices. They describe the evidence. They are **not** a probability that the time is right.

## Methods

Each is judged by its own rules. Scores are never added together; the first chosen one is shown first.

**Parashari.** Whole-sign houses from the Lagna and Vimshottari Dasha, both from the chart engine and with the person's ayanamsa. Asked: is the lord of the Mahadasha, Antardasha and Pratyantardasha connected (owns, stands in, aspects, stands with the lord) with the houses of the event? Is the lord of the Maha- or Antardasha connected with the ascendant or the matter's house in the event's divisional chart (D9 marriage, D10 career, D7 children, D24 education, D4 home, D12 parents, D3 siblings, D30 health)? Do Saturn (3, 7, 10) and Jupiter (5, 7, 9) both reach the house or its lord? The Pratyantardasha isn't asked for vague dates.

**KP (optional).** Krishnamurti ayanamsa, Placidus cusps. Does the sub-lord of the event's cusp signify the event's houses, and do the running Dasha lords? Not available where Placidus cusps don't exist (polar latitudes). The ruling planets are shown for the birthplace at the moment of calculation and aren't scored.

**Jaimini (optional).** Chara Dasha as in the chart engine, seven Chara Karakas, sign aspects. Is the karaka of the matter in, or aspecting, the running Dasha sign or the matter's house from it? Chara Dasha changes slowly, so it can only tell wide ranges apart.

**Pranapada, for reference only.** BPHS 3.71–74: one sign for every 15 palas (6 minutes) since sunrise, counted from the Sun (movable sign), its 9th (fixed) or 5th (dual). The verses speak of an *auspicious* birth, not of a correct time, and it passes through every sign in 72 minutes. It never changes a result.

## Sources, and what was not checked

| Rule | Status |
|---|---|
| What the divisional charts show (D1, D2, D3, D4, D7, D9, D10, D12, D24, D30) | Read: BPHS ch. 7 |
| What the houses show | Read in a summary of BPHS ch. 11; verse numbers not checked |
| Pranapada | Read in two versions; they differ on the 2nd house, which is shown as disputed |
| Saturn and Jupiter together | Read on a modern site (onlinejyotish.com); K.N. Rao's own texts not available |
| KP: marriage 2/7/11, separation 1/6/10, children 2/5/11, abroad 3/9/12, work 2/6/10/11 | Read on a modern site; Krishnamurti's Readers not checked |
| All other event houses of KP, node handling, all Jaimini event rules | Common practice, no source read. `status: "practice"` in the rules, and the result says so |

**Does rectification work?** The one published test found, [Stellium's empirical study](https://stellium.readthedocs.io/en/stable/development/specs/rectification/RECTIFICATION_REPORT.html) (63 people, 888 events, not peer-reviewed), found every timing technique at chance level for finding a birth time. The page says so before anything is asked.

Our own small check agrees. Four public figures with 7–9 events each, whole-day search; "better" is the share of the day that scored higher than the recorded time (50 % is what guessing gives):

| | Parashari | KP | Jaimini |
|---|---|---|---|
| Prince William | 85 % | 59 % | 59 % |
| Charles III | 97 % | 32 % | 43 % |
| Barack Obama | 58 % | 13 % | 21 % |
| Elizabeth II | 94 % | 86 % | 51 % |

**The recorded times were not found.** Of these 12 searches 9 ended "Inconclusive", 2 "Weak" and 1 (Jaimini, Charles III) "Moderate", which was a wrong answer. Four people prove nothing either way, but there is no evidence here that the methods find birth times. The rules were not tuned to these people. The dates in the fixture are from general knowledge and weren't checked against documents.

## Checks

- Ascendants, planets and Dashas agree with `computeBirthChart`; Chara Dasha equals the full engine's.
- Placidus cusps are checked against their definition (thirds of the semi-arc) at four places. They were not compared with a printed table.
- Every change of the D1, D9 and D10 ascendants found by a 5-second scan is in the result.
- Clock changes, a time that happened twice, a skipped time, war-time India, typed offsets, windows across midnight, polar places.
- Same request, same result.

Speed on the development computer: ±2 hours about 0.1–0.6 s; a whole day about 0.4 s for Parashari alone and 2–4 s for all three methods. The heaviest request allowed (40 vague events, whole day, all methods) took about 10 s and gave 303 KB; the limits are 60 s and 512 KB.

## Privacy

- Calculating needs an account, like a Kundli. Nothing is stored by it, and errors are logged by name only.
- An unfinished form is kept in the browser tab (`sessionStorage`) and tied to the account.
- Saving asks for consent. A report can be read and deleted by its owner only: Row-Level Security, no policy for administrators, no sharing link. The server calculates the report again itself; it takes no result from the browser. 20 reports per person.
- The request and result can't be changed after saving. A confirmed time is stored in `confirmed_date`, `confirmed_time` and `confirmed_at`, must lie in the searched range, and can be taken back. The birth details in the account are never touched.
- Reports are part of "Download my data", and "Delete birth data" removes them.
- Nothing on these pages is measured (`lib/tracking.ts`).

## Changing the rules

Edit `rules.ts`, raise `RULES_VERSION`, run `npx vitest run lib/astro/__tests__/rectification.test.ts`, and translate new labels (`docs/i18n.md`). Saved reports keep the version they were made with.
