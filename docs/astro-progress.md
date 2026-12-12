# Astro engine development progress

Phases follow the approved plan: 0 foundation, 1 birth data and astronomy, 2 charts and
houses, 3 strength, 4 dashas, 5 transits and Ashtakavarga, 6 yogas and doshas,
7 traditional utilities, 8 deterministic predictions. AI is out of scope. Conventions
and known issues: `docs/astro-conventions.md`.

## Phase 0: safety and foundation (complete, 2026-12-08)

No calculation output changed: the regression snapshots were recorded against the
original `chart.ts` and pass unchanged after the refactor.

| Change | Files |
| --- | --- |
| VedAstro reference source excluded from Git | `.gitignore` |
| Engine version for cache keys | `lib/astro/version.ts` (new), re-exported from `chart.ts` |
| Shared error types (`AstroError`, `ChartInputError` with code) | `lib/astro/errors.ts` (new), re-exported from `chart.ts` |
| Explicit option defaults in one place | `lib/astro/options.ts` (new), used by `computeBirthChart` |
| Content-based chart id | `lib/astro/chart-id.ts` (new, client-safe) |
| Regression snapshots: 5 births, non-default options, transits, Varshaphala, matching | `lib/astro/__tests__/regression.test.ts`, `__snapshots__/regression/*.json` |
| Foundation tests: options, chart id, errors | `lib/astro/__tests__/foundation.test.ts` |
| Fixture policy | `lib/astro/__tests__/fixtures/README.md` |
| Conventions and known issues | `docs/astro-conventions.md` |

Checks: typecheck, lint, 37 tests (3 files) and production build pass.

Not yet done: `chartId` is defined and tested but no API route or store uses it yet;
caching is wired in when a route needs it.

## Phase 1: birth data and astronomical foundation (complete, 2026-12-08)

Engine version 1.0.0 → 1.1.0 (calculation results changed for K1 and K2).

| Change | Files |
| --- | --- |
| K1: degree-based exaltation for the Moon (Taurus 0–3°) and Mercury (Virgo 0–15°) | `constants.ts` (`EXALTATION_RANGE_END`), `chart.ts` (`dignityOf`) |
| K2: Rahu/Ketu retrograde from actual speed | `chart.ts`, `predictive.ts` |
| K3: warning for Indian births before 1955 with local mean time; fractional fixed offsets accepted | `time.ts` (`historicalIndiaTimeNote`, `formatOffsetPrecise`, `localMeanTimeOffsetMinutes`), `schema.ts`, `chart.ts` (`birthWarnings`), `types.ts` (`meta.warnings`) |
| Polar-circle warning | `chart.ts` (`birthWarnings`) |
| Warnings shown under the birth summary; offsets shown with seconds | `components/astro/chart-guard.tsx` |
| K4: neutral Manglik wording in matching (convention documented) | `app/api/match/route.ts` |
| Sunrise definition as an explicit option (3 modes, default unchanged) | `ephemeris.ts` (`sunEvents`, `SunriseMode`), `options.ts`, `schema.ts`, `chart-id.ts`, `chart.ts`, `predictive.ts`, `types.ts` (`meta.sunrise`) |
| Apparent tropical and equatorial positions (declination for later strength work) | `ephemeris.ts` (`apparentPosition`) |
| Shared root solver; solar return now exact to 1 ms | `math.ts` (`bisectRoot`), `ephemeris.ts` (`findLongitudeCrossings`, `findSunLongitude`) |
| Temporary and compound relationships | `relationships.ts` (new) |
| Exact nakshatra/pada/yoga boundaries (30° was Krittika pada 1, now 2) | `chart.ts` (`pointPosition`, panchang yoga) |
| Reference fixtures with sources; inline Swiss Ephemeris values moved to a fixture | `__tests__/fixtures/*.json`, `engine.test.ts` |
| Tests | `reference.test.ts` (40), `foundation-phase1.test.ts` (24) |

Reviewed snapshot changes: Ayodhya 2024 Moon exalted → moolatrikona (K1); Rahu/Ketu
direct in the true-node chart (K2); warnings on Delhi 1947 and Tromsø 1985; solar return
0.116 s earlier (tighter solver); `meta.sunrise` and `meta.engine` labels. No position,
ascendant, pada or panchang value changed.

Not done in this phase, by decision:

- Nutation is still computed per evaluation in `planetPosition` (3× per planet). A chart takes about 4 ms, so sharing it is not worth the risk of changing results.
- No "time accuracy" input field: nothing consumes it yet; it belongs with birth-time sensitivity work.
- Manglik keeps the Lagna-or-Moon convention (see K4).

## Phase 2: chart and house calculation (complete, 2026-12-08)

Engine version 1.1.0 → 1.2.0 (new `bhavaChalit` field; polar ascendant corrected).

| Change | Files |
| --- | --- |
| Sripati Bhava Chalit (madhya, sandhi, planet → bhava), added to every chart | `houses.ts` (new), `chart.ts`, `types.ts` (`bhavaChalit?`) |
| K12: polar ascendant is now the rising ecliptic point | `ephemeris.ts` (`angles`) |
| Base degree-based drishti in virupas (not in the payload) | `drishti.ts` (new) |
| Divisional charts D1–D60 tested against independently stated rules at every part boundary | `__tests__/phase2.test.ts` |
| K9: vargottama highlight only on D9 | `components/astro/views.tsx` (`SaptavargaView`) |
| Bhava Chalit table on the House Report (shown when the chart has one) | `components/astro/views.tsx` (`HousesView`) |
| Swiss Ephemeris house fixture: 6 sites, 19°–70° latitude | `__tests__/fixtures/houses-swiss-ephemeris.json` |
| Tests | `phase2.test.ts` (49) |

Reviewed snapshot changes: `bhavaChalit` added to the five birth charts and `meta.engine`
labels changed. Tromsø 1985 (69.65° N) changed with K12: ascendant 216.88° (Scorpio) →
36.88° (Taurus), and every lagna-based value with it (houses, aspect house numbers,
Ashtakavarga, Chara dasha, varga ascendants, Manglik from the Lagna, yogas). No planet
position, Vimshottari date or panchang value changed in any chart.

Not done in this phase:

- Special-aspect strength (Mars, Jupiter, Saturn) is not in `drishti.ts`: sources differ on how it applies across each 30° range. Needs a cited reference before Drik Bala (Phase 3). Requires validation.
- D60 deity names: deferred until a source can be cited.
- K13 (saved charts are not recalculated after engine changes) is open and needs a decision.
- Other house systems (Placidus, KP) are not added: no calculation uses them yet.

## Phase 3: strength engine (complete, 2026-12-08)

Engine version 1.2.0 → 1.3.0 (new `strength` field and `strength-unavailable` warning).

| Change | Files |
| --- | --- |
| Shadbala: all six balas with every sub-component, required minimum and ratio; Bhava Bala (adhipati, dig, drishti) | `shadbala.ts` (new), `chart.ts` (`shadbalaInputFor`), `types.ts` (`strength?`, warning code) |
| Mean longitudes for Cheshta Bala | `mean-elements.ts` (new) |
| Special aspects (verified through Drik Bala) | `drishti.ts` (`sphutaDrishti`) |
| Shadbala page (replaces the "coming soon" placeholder): summary, Sthana and Kala breakdowns, planetary-war note, Bhava Bala | `components/astro/views.tsx` (`ShadbalaView`), `app/calculations/shadbala/page.tsx` |
| Book reference fixture | `__tests__/fixtures/shadbala-books.json` |
| Tests | `strength.test.ts` (62); `foundation-phase1.test.ts` polar test now expects the extra warning |

Reference: B.V. Raman's and V.P. Jain's worked examples (as transcribed in PyJHora's
tests; PyJHora 5.0.6 was run locally on Python 3.11.9 as a numbers-only cross-check).
Every component matches both examples within the tolerances in `strength.test.ts`, with
these documented exceptions: Mars Dig Bala in Raman (book value above the rule's maximum),
Mercury/Venus Cheshta Bala (K16), Sun/Mercury Saptavargaja in Jain (K14), Yuddha Bala (K15).

Reviewed snapshot changes: `strength` added to four birth charts; `meta.engine` labels;
Tromsø 21 Dec 1985 (polar night) gets `strength-unavailable` and no `strength`. No other
value changed.

Cost: about 4.4 ms per chart in total; `strength` adds about 5.6 KB to a 93 KB chart.

Not done in this phase:

- Yuddha Bala (K15), Ishta/Kashta Phala.
- Bhava Bala requires validation: no reference example available.
- Decisions needed: K14 (moolatrikona convention in Saptavargaja), K13 (recalculating saved charts).

## Phase 4: dashas (complete, 2026-12-08)

Engine version 1.3.0 → 1.4.0 (Chara dasha results change; new option and `meta.dashaYear`).

| Change | Files |
| --- | --- |
| K5: dasha year option `dashaYear` (`julian` default, `sidereal`, `tropical`, `savana`) for all dashas; recorded in `meta.dashaYear`; accepted by the API schema and part of `chartId` | `dasha.ts` (`DASHA_YEARS`), `options.ts`, `schema.ts`, `types.ts`, `chart-id.ts`, `chart.ts` |
| Vimshottari levels 4–5 (sookshma, prana) derived on demand; every sub-period split from its parent's actual start/end | `dasha.ts` (`vimshottariChildren`, `expandVimshottari`, `VIMSHOTTARI_LEVELS`; `withPratyantardashas` kept) |
| K6 resolved against K.N. Rao's text: no exaltation/debilitation adjustment (kept); antardashas in each sign's own direction; later cycles repeat the first cycle's years; Rao's Scorpio/Aquarius rules | `dasha.ts` (`charaSequenceForward`, `charaChildren`, `charaDasha`) |
| Vimshottari table opens down to prana, with times for short periods; dasha-year note on the three dasha pages; Chara rules note | `components/astro/tables.tsx` (`DashaTable` `getChildren`/`maxDepth`), `components/astro/views.tsx` |
| Dasha-year select in the form's Advanced section; saved-chart key includes it | `components/forms/kundli-form.tsx`, `lib/store.ts` |
| Reference fixture | `__tests__/fixtures/dasha-references.json` |
| Tests | `dasha.test.ts` (32); `foundation.test.ts` options default |

References and results:

- Vimshottari birth lord and balance: 5 examples from P.V.R. Narasimha Rao's textbook
  (ch. 16.4, as transcribed in PyJHora's tests), all within 1.5 days (the book rounds to
  days; one printed lord is a known misprint, Rahu is correct).
- Vimshottari and Yogini: every antardasha lord and start for 4 charts against PyJHora 5.0.6
  run locally (numbers only, sidereal year): same lords throughout, starts within 3 hours
  (largest 102 min), consistent with about 1″ difference in the Moon between the ephemerides.
- Chara (K.N. Rao, *Predicting Through Jaimini's Chara Dasha*): years per sign for Nixon,
  Rajiv Gandhi, Prince Charles, Elizabeth II and a 1967 chart all match the book; dasha
  sequences match where the lagna agrees (Elizabeth II: the book uses a Capricorn lagna,
  the commonly published birth data give Sagittarius, so her sequence is checked with the
  lagna fixed); her second cycle (Capricorn 1994–96) confirms repeated years; antardasha
  order matches Exercise One and the 1967 chart. Birth data for the public figures are the
  commonly published data, not from the book. PyJHora's "KN Rao" mode applies +1 / −1 for
  exaltation/debilitation, which Rao's own text rejects; it was not used as a reference for
  Chara.

Reviewed snapshot changes: Chara antardasha order and later-cycle years in all five birth
charts; one first-cycle change (Tromsø 1985 Aquarius 3 → 10 years: dual-lord rule, K17);
`meta.dashaYear: "julian"`; `meta.engine` labels. Vimshottari and Yogini unchanged.

Cost: dasha calculation unchanged within measurement noise (Chara about 0.15 ms more
where Rao's cycle rule gives more periods in 120 years); chart size about 88 KB.

Not done in this phase:

- K17: Scorpio/Aquarius when both lords have a different number of companions requires validation.
- Saved charts keep the dashas of the engine that made them (K13): a chart saved before 1.4.0 shows the old Chara antardashas and cycles until it is generated again.
- No other dasha systems (Ashtottari, Narayana, Kalachakra and so on) and no "true" (solar-return) dasha years; not in the approved Phase 4 scope.

## Phase 5: transits and Ashtakavarga (complete, 2026-12-08)

Engine version 1.4.0 → 1.5.0 (new fields in the transit report). Birth-chart results are
unchanged; the stored chart shape is unchanged.

| Change | Files |
| --- | --- |
| K11: station-aware longitude crossings; new exact sign-ingress finder (retrograde re-entries included) | `ephemeris.ts` (`findLongitudeCrossings` same signature, `findSignIngresses`, `SignIngress`) |
| Prastaraka, Trikona and Ekadhipatya Shodhana, Rasi/Graha/Shodhya Pinda, Kakshya; optional rule table for `computeAshtakavarga` (default unchanged); module made client-safe | `ashtakavarga.ts`, `.eslintrc.json`, `docs/architecture.md` |
| Transit report: per planet BAV bindus, SAV, kakshya lord and bindu, vedha, next sign change; Sade Sati periods (exact, 10 years back to 30 ahead). All fields optional and additive; `computeTransits(natal, at, { details: false })` gives the old shape; API schema unchanged | `predictive.ts` (`gocharaVedha`, `VEDHA`, `sadeSatiPeriods`) |
| Ashtakavarga page: Shodhana and Pindas table, Prastaraka with a planet picker, note on the bindu tables. Transits page: BAV, kakshya, vedha and next-sign-change columns, Sade Sati periods table | `components/astro/tables.tsx` (`ShodhanaTable`, `PrastarakaTable`), `components/astro/views.tsx` |
| Reference fixtures | `__tests__/fixtures/ingress-swiss-ephemeris.json`, `__tests__/fixtures/ashtakavarga-books.json` |
| Tests | `phase5.test.ts` (34) |

References and results:

- Sign ingresses against Swiss Ephemeris 2.10.03 (pyswisseph run locally, numbers only,
  sidereal Lahiri, independent hourly brute-force scan): 251 events for all nine bodies over
  2–41 years. Same sequence of signs and directions everywhere; time difference × speed
  ≤ 10.7″ (planets), 0.1″ (mean node), 55″ (true node, whose position still needs
  validation). A target 0.0002° short of a Mercury station gives both crossings; the old
  1-day scan found none.
- Ashtakavarga against P.V.R. Narasimha Rao, chapter 12 (as transcribed in PyJHora's tests):
  Shodhana rules and Pindas reproduce all 21 Pinda values of chart 7 and example 40–42 of
  chart 11 (which also show that the Lagna counts as occupying a sign). The book's bindu
  tables differ from the engine's (BPHS/Raman) in four rows of the Moon and Venus (K18);
  with those rows swapped in, the book's BAVs, SAVs and the full Prastaraka match exactly;
  the other five planets match with the engine's own table.
- Vedha table: Gochara Phaladeepika ch. 22 and Pulippani agree; nodes from Pulippani.
  No numeric worked example exists, so the rule tests are per branch.

Reviewed snapshot changes: the Mumbai 1990 transit snapshot gains the new fields (all
additive; the Sun's Capricorn ingress, 14 Jan 2026 09:37 UTC, is the published Makar
Sankranti time); `meta.engine` labels.

Cost: `computeTransits` with details about 0.3 s (mean node) and 0.45 s (true node) on this
machine, mostly the 40-year Saturn scan and the node's next ingress; it runs in the API
route. `details: false` costs what it did before.

Not done in this phase:

- K18: which Ashtakavarga tables to use (BPHS/Raman kept) is a convention decision.
- K19: whether Rahu and Ketu can cause vedha requires validation (they do in the engine).
- Rahu/Ketu are not counted as occupying a sign in Ekadhipatya Shodhana (not settled by the examples).
- Vipareeta vedha, transit timing of kakshya changes, and Ashtakavarga-based longevity or
  prediction are not implemented (prediction is Phase 8).
- True node position still needs validation (difference up to 55″ against Swiss Ephemeris).

## Phase 6: yogas and doshas (complete, 2026-12-10)

Engine 1.6.0. Rules, sources and statuses are tabulated in `docs/astro-conventions.md`
(Yogas and doshas).

Done:
- Each yoga now has `id`, `rule`, `source`, `status`, `evidence` and `cancellation`
  (added as optional fields to `Yoga`; all existing names and fields kept, so the Yogas page,
  paper view and APIs are unchanged in shape). Rules read from Phaladeepika (tr. V. Subrahmanya
  Sastri) ch. 2, 6 and 7.
- Benefic/malefic classification from Phaladeepika 2.27 (waning Moon and afflicted Mercury are
  malefic) replaces the fixed natural-benefic list in Adhi, Amala and the new rules; full
  aspects from 2.23 for Neecha Bhanga.
- Corrected: Pancha Mahapurusha also counts kendras from the Moon (6.4) (sign-based own or exaltation test,
  same result as the old dignity check for these five planets); Adhi also from the Lagna and with the 2.27
  benefics; Kemadruma cancellation also by a planet with the Moon; Neecha Bhanga adds the
  sign lord's aspect (7.28).
- New: Shakata, Lakshmi, Saraswati, Shubha Kartari, Papa Kartari, Dharma-Karmadhipati,
  Harsha, Sarala, Vimala; Vesi/Vasi/Ubhayachari report their Shubha/Papa variant; Kaal Sarp
  reports its (modern) type.
- Yogas page: "Rule checked" / "Requires validation" badge, expandable rule, source and
  evidence, cancellations in the "Not present" list, and a note for charts saved before 1.6.0.

Tests: `yogas.test.ts`, 20 tests: the 2.27 classification and 2.23 aspects, then each rule's
positive and negative branch (and cancellation) on constructed positions, unique ids, status
for unsourced rules, and every pre-1.6.0 yoga name kept. Full suite 298 tests, lint, typecheck
and production build pass.

Regression charts, yoga results changed (by name, reviewed):
- Ayodhya 2024: Sasa now present (Saturn in Aquarius, 10th from the Moon, 11th from the
  Lagna; 6.4); Adhi now absent (only Venus qualifies once afflicted Mercury and the Moon's
  phase are applied); Saraswati present.
- Delhi 1947: Dharma-Karmadhipati (Saturn rules 9 and 10, in house 3), Sarala.
- Mumbai 1990: Harsha. New York 2021: Harsha, Sarala.
- Tromsø 1985: Adhi now absent (only Venus); Dharma-Karmadhipati, Vimala.

Open / requires validation:
- No published horoscope with a stated yoga was used, so rules are "checked" against the
  text, not verified against worked examples.
- K7 (partly fixed): Budha-Aditya, Chandra-Mangala, Raja Yoga, Parivartana, Kaal Sarp and
  Manglik have no checked source; no strength qualifications anywhere.
- K20: readings where the text is not explicit (Adhi count, Kemadruma cancelling planets,
  waxing threshold, no node aspects).
- Manglik cancellations are not applied (no checked source); the result shape is unchanged.
- Not implemented: the other bhava yogas of 6.44–6.69, Duryoga reversal, Kahala, Parvata,
  Nabhasa and Sankhya yogas, Dhana yogas.

## Phase 7: traditional utilities (complete, 2026-12-10)

Engine 1.7.0. Scope chosen by dependency and value (the phase list allows this): utilities
that build on the existing engine and can be checked against a text or an independent
calculation. Details in `docs/astro-conventions.md` (Panchang, Matching, Traditional utilities).

Done:
- Panchang: start and end instants of the tithi, nakshatra, yoga and karana at birth
  (`panchangSpan`), shown on the Planetary Positions page. Within 5 s of Swiss Ephemeris at
  8 instants × 4 limbs (tolerance 10 s); includes a tithi ending 33 s after the instant.
- Arudha padas A1–A12 (A12 = Upapada) from BPHS 29–30, as `chart.arudhas`, shown on the
  House Report. Agrees with PyJHora on 58 of 60 padas; the 2 others are Scorpio/Aquarius
  houses (K22).
- Tarabala (Narada Purana 56.21.286) and Chandrabala (56.20.272) in the transit report and
  as chips on the Transits page. Chandrabala reuses the existing gochara vedha.
- Matching (K8, partly resolved): Varna, yoni enemies, Gana membership, Nadi columns and
  Bhakoot placements checked against Narada Purana 56.34; Bhakoot exception and same-sign
  remarks as `notes` (score unchanged); South Indian Mahendra, Stree Deergha, Rajju and Vedha
  as `southIndian` (not added to the 36 points), shown on the match report.
- All additions are optional fields: existing API responses keep their shape and values (no
  existing snapshot value changed).

Tests: `phase7.test.ts`, 22 tests. Full suite 320 tests, lint, typecheck and production
build pass. Checked in the browser: House Report (Arudha table), Planetary Positions
(Panchang times), Transits (Tarabala/Chandrabala), match report (South Indian checks).

Open / requires validation:
- K8: point values of Vashya, Tara, Yoni and Gana (no text gives points; PyJHora's tables
  differ on 6 of 8 kootas); whether the Bhakoot exception should restore points.
- K21: Tarabala in rounds of nine and the tara names. K22: Scorpio/Aquarius house lords for
  Arudha.
- Mahendra, Rajju and Vedha have no checked source (they agree with PyJHora).

Deferred (not implemented): Muhurta and the Good Time Finder (a large rule set of its own),
Dasha Sandhi (no agreed definition found), Numerology (not a Jyotisha calculation), Pancha
Pakshi and Ghataka Chakra (no source available here).

## Phase 8: deterministic predictions (complete, 2026-12-10)

Engine 1.8.0. Categories: marriage, and career and job changes (as the brief says to begin).
Wealth, property, education, children, foreign travel and health are not started.

Design (details in `astro-conventions.md`, "Predictions"): traditional facts (`facts.ts`) are
separate from the rule data (`catalogue.ts`), the interpreter (`evaluate.ts`) and the scoring
and timing (`engine.ts`). All are pure and deterministic.

| Brief item | Where |
| --- | --- |
| Declarative rule catalogue | `RULES` (26 rules), plain data with id, source and status |
| Natal, dasha, transit, category rules | `kind`: natal (10), dasha (8), dasha-relation (1), transit (7); `category` |
| Rule evidence | every natal outcome and every window component carries its evidence text |
| Supportive and obstructive conditions | `effect`; plus "change" (career) |
| Rule weights, strength modifiers | weight 1–3 (editorial, K23); dignity factor of Phaladeepika 20.30 |
| Event windows, interval intersection | antardashas cut at transit sign changes, scored piece by piece |
| Prediction ranking | by score, then date; labelled as rule points, not probability |

Sources: Phaladeepika 5.1–5.9, 10.1–10.15, 20.11–20.48, 26 (tr. V. Subrahmanya Sastri), read
in translation and restated in our own words. Three rules are marked "requires validation"
(MAR-D-02 and the unsourced CAR-N-03, CAR-D-04; see K24–K27).

UI: the Life Prediction page (`/advanced/life-prediction`, previously a "coming soon"
placeholder) shows each rule with its outcome and evidence, the profession indicators, the
ranked windows with their breakdowns, and the change periods. It carries a notice that scores
are uncalibrated and not probabilities. Look-ahead: 5–30 years from today.

API: `POST /api/predictive` gained `kind: "predictions"` (additive; `transits` and
`varshaphala` unchanged). `predictiveService.predictions`, `astroAPI.predictions`.

Tests: `phase8.test.ts` (18): catalogue integrity; each natal rule on constructed charts;
significators and transit signs; on a real chart, every window's transit claims recomputed
from the ephemeris, period claims checked against the window's dasha lords, score = Σ
components, ranking order, determinism, range errors. Full suite 338 passed; lint, typecheck
and build pass; page and API checked in the browser.

Not done, by design: no statistical probability (no outcome data), no AI text.
