# Kalyan astro engine: calculation conventions

This file records every calculation convention the engine (`lib/astro`) uses today, the
validation status of each, and the known issues. It describes the code as of engine
version `1.8.0` (`lib/astro/version.ts`). Update it in the same change as any calculation.

Status labels:

- **Verified**: checked against an external reference with a stated tolerance (see the test).
- **Checked**: reviewed by hand against the classical rule; no external numeric reference yet.
- **Needs validation**: implemented, but neither of the above.

## Options and determinism

- Every calculation receives its options explicitly. Defaults are defined once, in
  `lib/astro/options.ts` (`DEFAULT_CHART_OPTIONS`: Lahiri ayanamsa, mean node). There is no
  module-level mutable setting. Options: `ayanamsa`, `nodeType`, `sunrise`, `dashaYear` (see below).
- Output is deterministic for the same input, options and engine version, except
  `meta.generatedAt` (wall-clock time of the calculation).
- Cache identity: `chartId(input, options)` in `lib/astro/chart-id.ts`. It covers date,
  time, latitude, longitude, time zone, fixed UTC offset, resolved options and
  `ENGINE_VERSION`; it excludes name, gender, place name and country.
- Warnings: conditions that make part of a result uncertain are returned in
  `meta.warnings` (`historical-india-time`, `polar-latitude`) and shown under the birth
  summary in the UI. The calculation itself is not altered.
- Errors: invalid input throws `ChartInputError` (`lib/astro/errors.ts`, code
  `invalid_input`), which the API returns as HTTP 400. Any other error is a defect (HTTP 500).

## Time

| Item | Convention | Code | Status |
| --- | --- | --- | --- |
| Input | Local civil date `YYYY-MM-DD`, time `HH:mm[:ss]`, IANA zone; years 1800–2200 | `schema.ts`, `chart.ts` `birthInstant` | Checked |
| Zone offsets | The runtime's IANA database via `Intl` | `time.ts` `tzOffsetMinutes` | Verified (1943 +06:30, IST) |
| DST gap | Non-existent wall time is shifted forward | `zonedTimeToUtc` | Verified |
| DST overlap | Ambiguous wall time takes the earlier instant | `zonedTimeToUtc` | Verified |
| Fixed offset | `utcOffsetMinutes` overrides the zone database; fractions allowed (local mean time, e.g. 291.5 = +04:51:30) | `fixedOffsetToUtc` | Verified by test |
| Historical India | The zone database applies railway time to all of India (Madras time +05:21:10 from 1870, IST from 1906). Its own notes say Bombay and Calcutta kept city times for decades after 1906, without exact data. Births in `Asia/Kolkata` before 1955 get a `historical-india-time` warning with the local mean time of the birth longitude; no offset is guessed | `historicalIndiaTimeNote` | Checked against the IANA `asia` file |
| Julian Day | UT, from the Unix epoch | `julianDay` | Checked |

## Astronomy

| Item | Convention | Code | Status |
| --- | --- | --- | --- |
| Ephemeris | astronomy-engine 2.1.19 (MIT): apparent geocentric ecliptic positions, true equinox of date | `ephemeris.ts` | Verified: vs JPL Horizons DE441 at 12 dates 1800–2200, all seven grahas, longitude ≤ 10″ and latitude, RA, declination ≤ 17″ (tolerances 15″ / 20″), compared at the same Terrestrial Time; vs Swiss Ephemeris at 3 dates (≤ 20″) |
| Equatorial position | Apparent right ascension and declination of date (`apparentPosition`) | `apparentPosition` | Verified with the ephemeris row |
| ΔT (TT − UT) | astronomy-engine's model (Espenak–Meeus polynomials, extrapolated for the future). Matches Horizons within 5 s up to 2024 (4.7 s in 2024). For the future, Horizons freezes ΔT at about 69 s while the engine extrapolates (203 s in 2100, 442 s in 2200); true future ΔT is unknown, so future Moon positions carry up to about 3′ of uncertainty by 2200. The ascendant uses UT and is not affected | `makeContext` | Documented convention |
| Ayanamsa | Mean value = value at reference epoch + IAU 1976 general precession since then; "true" ayanamsa adds nutation in longitude and is subtracted from true-equinox longitudes | `ayanamsa.ts`, `makeContext` | Verified: Lahiri, Raman, Krishnamurti and Fagan/Bradley within 1.7″ of Swiss Ephemeris 2.10.04 at 12 dates 1800–2200 |
| Mean node | Meeus, *Astronomical Algorithms* 47.7, mean equinox, minus mean ayanamsa; default | `meanNodeTropical` | Verified (Rahu, 3 dates) |
| True node | Osculating node from the Moon's state vector, minus true ayanamsa | `trueNodeTropical` | Needs validation: at 5 sign ingresses 2020–2026 it differs from the Swiss Ephemeris true node by up to 55″ (time difference × speed) |
| Daily speed | Central difference over ±0.25 day | `planetPosition` | Checked |
| Ascendant and MC | Apparent sidereal time (GAST), true obliquity; standard formulas. The ascendant is the **rising** intersection of the ecliptic and horizon: inside the polar circles the standard formula can return the setting one, which is then replaced by the opposite point (fixed in 1.2.0) | `angles` | Verified: vs Swiss Ephemeris within 10″ at 6 sites including 69.65° N; rising and on the horizon at 9 latitudes from −75° to 78° through a whole day (geometric test) |
| Sunrise, sunset | Option `sunrise`: `upper-limb-refracted` (default; Sun's centre at −(34′ + semi-diameter) geometric altitude), `centre-refracted` (−34′), `centre-geometric` (0°). Sea level. Recorded in `meta.sunrise` | `sunEvents` | Verified: JPL Horizons airless altitude at the engine's instants within 0.005° (about 2 s) for 5 sites and all 3 modes |
| Longitude crossings and sign ingresses | Station-aware (since 1.5.0): sample every step (Sun 1 d, Moon 0.25 d, Mercury 1 d, Venus and Mars 2 d, Jupiter 4 d, Saturn 5 d, mean node 2 d, true node 0.25 d), add each station (motion changes direction between steps; bisected to 1 s) as a sample, so the longitude is monotonic between samples; bisect each crossing to 1 ms. Steps are under half the shortest gap between stations measured hourly 1990–2050 (Mercury 19.75 d, Venus 40.75, Mars 60, Jupiter 117.5, Saturn 133.75). The true node has micro-loops; those shorter than 6 h span under 0.06″ and are not resolved. Used for solar returns, next sign change and Sade Sati periods | `findLongitudeCrossings`, `findSignIngresses`, `findSunLongitude` | Verified: sign ingresses vs Swiss Ephemeris 2.10.03 (brute-force hourly scan, Lahiri) for all bodies over 2–41 years, 251 events: same sequence of signs and directions; time difference × speed ≤ 10.7″ for planets, 0.1″ mean node, 55″ true node; crossings 0.0002° from a Mercury station found on both sides (the old 1-day scan found none) |
| Vedic day | Starts at the sunrise preceding the moment | `computePanchang` | Checked |

## Chart

| Item | Convention | Code | Status |
| --- | --- | --- | --- |
| Houses | Whole sign: house 1 is the ascendant's sign. All house-based results (`houses`, `planets[].house`, aspects, yogas, Ashtakavarga, Chara dasha) use whole signs | `computeBirthChart` | Checked |
| Bhava Chalit | Sripati: the ascendant and MC are the madhyas of bhavas 1 and 10, each quadrant is trisected (Porphyry), and the sandhi opening bhava *n* is the midpoint of madhyas *n − 1* and *n*. A planet is in the bhava whose sandhi it has reached. Returned as `bhavaChalit` (madhya, sandhi, planet → bhava); shown on the House Report; not yet used by other calculations | `houses.ts` | Verified: madhyas equal Swiss Ephemeris Porphyry cusps and sandhis equal its Sripati cusps within 0.00001° (6 sites, 19°–70° latitude) |
| Nakshatra, pada | 13°20′ and 3°20′ equal divisions from 0° Aries, computed as ⌊lon × 27 / 360⌋ and ⌊lon × 108 / 360⌋ so exact boundaries are exact | `pointPosition` | Verified by boundary tests |
| Retrograde | Speed < 0 for every body. The mean node always moves backwards; the true node is sometimes direct | `computeBirthChart`, `computeTransits` | Verified by test |
| Exaltation | Exaltation sign; for the Moon only Taurus 0–3° and for Mercury only Virgo 0–15° (BPHS), the rest of those signs being moolatrikona / own. Rahu exalted in Taurus, Ketu in Scorpio (one of several schools) | `dignityOf`, `EXALTATION`, `EXALTATION_RANGE_END` | Verified by boundary tests |
| Moolatrikona | Degree ranges: Sun Leo 0–20, Moon Taurus 3–30, Mars Aries 0–12, Mercury Virgo 15–20, Jupiter Sagittarius 0–10, Venus Libra 0–15, Saturn Aquarius 0–20 | `MOOLATRIKONA` | Verified by boundary tests |
| Other dignity | Own sign, else the planet's natural relationship to the sign lord. `dignity` deliberately stays on natural relationships; compound relationships are available separately | `dignityOf`, `NATURAL_RELATIONS` | Checked |
| Temporary relationship | Planets in the 2nd, 3rd, 4th, 10th, 11th, 12th sign from a planet are its temporary friends; others temporary enemies | `relationships.ts` | Verified by test |
| Compound relationship | Natural + temporary: friend+friend great friend, friend+enemy neutral, neutral+friend friend, neutral+enemy enemy, enemy+friend neutral, enemy+enemy great enemy. Seven planets only | `relationshipTables` | Verified by test |
| Combustion | Orb from the Sun (direct / retrograde): Moon 12, Mars 17, Mercury 14/12, Jupiter 11, Venus 10/8, Saturn 15 | `COMBUSTION_ORB` | Checked |
| Aspects | Whole sign. All planets aspect the 7th; Mars also 4 and 8; Jupiter 5 and 9; Saturn 3 and 10; Rahu and Ketu 5, 7 and 9 (one school) | `computeAspects` | Checked |
| Aspect strength (drishti) | Degree based, in virupas (0–60), d = aspected − aspecting: 0 below 30°; (d − 30)/2 to 60°; d − 45 to 90°; (120 − d)/2 + 30 to 120°; 150 − d to 150°; 2(d − 150) to 180°; (300 − d)/2 to 300°; 0 beyond. Seven planets only. Special aspects (`sphutaDrishti`): Mars +15, Jupiter +30, Saturn +45 over the 30° range ending at each special-aspect distance (Raman), so each is full at its exact distance; values can exceed 60. Used by Drik and Bhava Drishti Bala | `drishti.ts` | Checked: classical values, continuity and range by test. Verified through Drik Bala: reproduces both worked books within 0.02 virupa |

## Divisional charts (`varga.ts`)

All are Parashari (BPHS) starting-sign rules, mapped from the sidereal longitude. Every
division is tested against a separate restatement of its rule (counting from named
signs, independent of the code's arithmetic) in every part of every sign, at the start,
middle and end of each part and 1e-7° either side of each boundary (`phase2.test.ts`).

| Division | Rule | Status |
| --- | --- | --- |
| D2 Hora | Odd signs: 0–15 Leo, 15–30 Cancer; even signs reversed | Verified by test |
| D3 Drekkana | Sign, 5th, 9th | Verified by test |
| D4 Chaturthamsa | Sign, 4th, 7th, 10th | Verified by test |
| D7 Saptamsa | Odd: from the sign; even: from the 7th | Verified by test |
| D9 Navamsa | Movable from itself, fixed from the 9th, dual from the 5th (equivalently `sign × 9 + part`) | Verified by test |
| D10 Dashamsa | Odd: from the sign; even: from the 9th | Verified by test |
| D12 Dwadashamsa | From the sign | Verified by test |
| D16 Shodashamsa | Movable Aries, fixed Leo, dual Sagittarius | Verified by test |
| D20 Vimshamsa | Movable Aries, fixed Sagittarius, dual Leo | Verified by test |
| D24 Chaturvimshamsa | Odd from Leo, even from Cancer | Verified by test |
| D27 Bhamsa | Fire from Aries, earth from Cancer, air from Libra, water from Capricorn | Verified by test |
| D30 Trimshamsa | Unequal parts. Odd: 5 Aries, 5 Aquarius, 8 Sagittarius, 7 Gemini, 5 Libra. Even: 5 Taurus, 7 Virgo, 8 Pisces, 5 Capricorn, 5 Scorpio | Verified by test |
| D40 Khavedamsa | Odd from Aries, even from Libra | Verified by test |
| D45 Akshavedamsa | Movable Aries, fixed Leo, dual Sagittarius | Verified by test |
| D60 Shashtiamsa | From the sign itself. Deity names are not included: they wait for a source we can cite | Verified by test |

## Strength (`shadbala.ts`, `mean-elements.ts`, `drishti.ts`)

Shadbala of the seven planets and Bhava Bala of the twelve Sripati bhavas, in virupas
(60 = 1 rupa), returned as `strength` in the chart (engine 1.3.0+). Absent, with a
`strength-unavailable` warning, when the Sun does not both rise and set on the birth day
(polar day or night), because Kala Bala needs the day and night. Values are not rounded.

References (numbers only, see `__tests__/fixtures/shadbala-books.json`): B.V. Raman,
*Graha and Bhava Balas*, standard horoscope (16 Oct 1918, Bangalore, Raman ayanamsa), and
V.P. Jain, *Shadbala & Bhavabala* (13 Sep 1981, Delhi, Lahiri), both as transcribed in
PyJHora 5.0.6's tests (second-hand: the books themselves were not available). PyJHora was
run locally as a cross-check; none of its code is used.

| Component | Convention | Status |
| --- | --- | --- |
| Uchcha | Arc from the deep debilitation point (0–180°) / 3 | Verified: both books (Jain within 0.01; Raman within 0.71, the book rounds positions) |
| Saptavargaja | D1, D2, D3, D7, D9, D12, D30. Moolatrikona 45 (D1 only, by the BPHS degree ranges), own sign 30, else by compound relationship to the sign lord (temporary relationships from the rasi chart): 22.5 / 15 / 7.5 / 3.75 / 1.875. Exaltation earns nothing extra | Verified: Raman exactly; Jain exactly except the Sun and Mercury (K14) |
| Ojayugma | 15 each for an odd rasi and an odd navamsa (Moon, Venus: even) | Verified: both books exactly |
| Kendradi | Whole sign from the lagna: kendra 60, panaphara 30, apoklima 15 | Verified: Raman exactly (the example does not distinguish whole sign from bhava) |
| Drekkana | 15 in the 1st decanate for Sun, Mars, Jupiter; 2nd for Mercury, Saturn; 3rd for Moon, Venus | Verified: Raman exactly |
| Dig | Arc (reduced to 0–180°) from the powerless bhava madhya / 3: Sun, Mars from the 4th; Moon, Venus from the 10th; Mercury, Jupiter from the 7th; Saturn from the 1st | Verified: Jain within 0.01, Raman within 0.37 except Mars, whose book value (64.30) exceeds the rule's maximum of 60 (an arc of 192.9° not reduced) |
| Nathonnatha | From the Sun's hour angle H: Sun, Jupiter, Venus 60 × (180 − \|H\|)/180, full at apparent noon; Moon, Mars, Saturn the complement; Mercury 60 | Verified: within 0.28 (Raman) and 0.04 (Jain) |
| Paksha | Sun–Moon arc E (0–180°): benefics E/3, malefics 60 − E/3; the Moon always 2E/3 (her Cheshta Bala). Benefic: Jupiter, Venus, waxing Moon, Mercury alone or with more benefics (tie: nearest planet decides); malefic: Sun, Mars, Saturn, waning Moon, Mercury with more malefics | Verified: within 0.03; the waning-Moon case is not in either example (needs validation) |
| Tribhaga | Thirds of day (sunrise–sunset): Mercury, Sun, Saturn; of night (sunset–next sunrise): Moon, Venus, Mars; Jupiter always 60 | Verified: both books exactly |
| Abda, Masa | 15 / 30 to the lord of the 360-day year / 30-day month. Ahargana A = Julian Day (0h of the Vedic day's civil date) − 2433837.5; year lord = weekday of day 360⌊A/360⌋ + 1, month lord likewise with 30. This epoch reproduces Raman's Table I; it does not coincide with a count from the Kali epoch | Verified: both books' lords |
| Vara, Hora | 45 to the weekday lord of the Vedic day; 60 to the lord of the 60-minute hora since sunrise (Chaldean order from the day lord) | Verified: both books exactly |
| Ayana | (24 ± kranti) × 60/48, kranti = declination of the sayana longitude with the Surya Siddhanta obliquity 24° (planet's latitude ignored). North adds for Sun, Mars, Jupiter, Venus; south for Moon, Saturn; either for Mercury. Sun doubled (its Cheshta Bala) | Verified: within 0.52 (Raman), 0.20 (Jain). Raman's book matches the 24° kranti, not the true declination (Moon: book −10.75°, 24° kranti −10.82°, true −5.91°) |
| Yuddha | Planetary war (two of Mars–Saturn within 1°) is detected and reported in `planetaryWars`; Yuddha Bala is **not applied** (K15) | Not implemented |
| Cheshta | Mars, Jupiter, Saturn: seeghrochcha = mean Sun, mean = planet's mean longitude; Mercury, Venus: seeghrochcha = planet's heliocentric mean longitude, mean = mean Sun. Kendra = seeghrochcha − ½(mean + true) along the short arc, reduced to 0–180°, / 3. Sun and Moon 0 (see Ayana and Paksha). Mean longitudes: Meeus table 31.A (VSOP87), mean equinox of date | Verified for Mars, Jupiter, Saturn within 0.46; Mercury differs by 4.3–4.4 and Venus by 0.7–1.1 because the books use Surya Siddhanta mean longitudes (K16) |
| Mean longitudes | Meeus table 31.A polynomials | Verified: true heliocentric longitudes (astronomy-engine) stay within each planet's equation of centre of them and average to them, 1800–2200 |
| Naisargika | 60 × n/7: Sun 7, Moon 6, Venus 5, Jupiter 4, Mercury 3, Mars 2, Saturn 1 | Verified |
| Drik | ¼ × (Σ aspects of benefics − Σ aspects of malefics) on the planet, using `sphutaDrishti` (base BPHS values plus Mars +15 in 90–120° and 210–240°, Jupiter +30 in 120–150° and 240–270°, Saturn +45 in 60–90° and 270–300°) | Verified: both books within 0.02 |
| Required minimum | Sun 6.5, Moon 6, Mars 5, Mercury 7, Jupiter 6.5, Venus 5.5, Saturn 5 rupas (BPHS); `ratio` = rupas / minimum | Checked |
| Bhava Bala | Adhipati = Shadbala of the lord of the bhava madhya's sign; Dig = 60 in the bhava where the madhya's sign nature is strongest (nara 1st, jalachara 4th, keeta 7th, chatushpada 10th), 10 less per bhava away; Drishti = Σ benefic − Σ malefic `sphutaDrishti` on the madhya, ¼ each except Jupiter and Mercury in full. Sign natures: nara Gemini, Virgo, Libra, Aquarius, Sagittarius 0–15°; jalachara Cancer, Pisces, Capricorn 15–30°; keeta Scorpio; chatushpada Aries, Taurus, Leo, Sagittarius 15–30°, Capricorn 0–15° | **Needs validation**: no reference example available (PyJHora's own Bhava Bala does not reproduce Raman's book and could not serve) |

## Panchang and upagrahas

| Item | Convention | Status |
| --- | --- | --- |
| Values | Computed at the birth moment; the weekday starts at sunrise as defined by the `sunrise` option | Checked |
| Limb start and end (1.7.0) | The instants the tithi, nakshatra, yoga and karana shown began and end: Newton iteration on Moon − Sun, Moon, or Sun + Moon (sidereal), to under 1 s (`findPanchangTime`, `panchangSpan`). Limits belong to the index shown, so they always bracket the birth moment | Verified by test (Swiss Ephemeris, 8 instants × 4 limbs: within 5 s) |
| Tithi | (Moon − Sun) / 12° | Checked |
| Karana | (Moon − Sun) / 6°: Kimstughna, then the 7 movable karanas ×8, then Shakuni, Chatushpada, Naga | Checked |
| Yoga | (Sun + Moon) / 13°20′ | Checked |
| Dhuma group | Dhuma = Sun + 133°20′; Vyatipata = 360 − Dhuma; Parivesha = Vyatipata + 180; Indrachapa = 360 − Parivesha; Upaketu = Indrachapa + 16°40′ | Checked |
| Gulika, Mandi | Day (or night) split into 8 parts ruled by weekday lords from the day lord (night: from the 5th weekday lord). Gulika = ascendant at the **start** of Saturn's part, Mandi = ascendant at its **middle** (one of several schools) | Needs validation |

## Panchang of a day and Muhurta (`day.ts`, `muhurta.ts`)

Reference: the times Drik Panchang prints for New Delhi, 13–19 December 2026 (fixture
`day-panchang-drikpanchang.json`). One city and one week: it covers every weekday once, not every season.

| Item | Convention | Status |
| --- | --- | --- |
| Day | Sunrise to next sunrise (upper limb, refraction). Places where the Sun doesn't rise and set that day are refused | Verified by test |
| Moonrise, moonset | Moon's centre on the true horizon, no refraction: the reference uses this (14 of 14 within 30 s; the upper-limb definition is about 4 min off) | Verified by test |
| Rahu Kalam, Yamaganda, Gulika Kalam | Eighths of daylight. Sunday to Saturday: 8 2 7 5 6 4 3; 5 4 3 2 1 7 6; 7 6 5 4 3 2 1 | Verified by test. Some websites shift Yamaganda by one part |
| Dur Muhurtam | Fifteenths of daylight. Sunday to Saturday: 14; 9, 12; 4 and the night's 7th; 8; 6, 12; 4, 9; 1, 2 | Verified by test. Other tables exist |
| Abhijit | 8th fifteenth of daylight; none on Wednesday | Verified by test |
| Choghadiya | Eighths of day and night; the night has its own order | Sunday verified by test; the other weekdays follow published starting tables |
| Hora | Twelfths of day and night, from the weekday lord | Sunday verified by test |
| Panchaka | (tithi 1–30 + weekday, Sunday 1 + nakshatra + lagna, Aries 1) mod 9: 1 Mrityu, 2 Agni, 4 Raja, 6 Chora, 8 Roga | Verified by test: 14 of 14 windows of 13 December 2026 |
| Muhurta grades | Kalyan's own combination, described at the top of `muhurta.ts` and on the page | Own rule, not classical |

Not implemented: Varjyam and Amrit Kalam (no reliable ghati table at hand) and event dates such as
weddings (sources disagree; a chosen book is needed).

## Dashas (`dasha.ts`)

| Item | Convention | Status |
| --- | --- | --- |
| Dasha year | Option `dashaYear`: `julian` (default, 365.25 days), `sidereal` (365.256363), `tropical` (365.24219), `savana` (360). Applies to all three dashas; recorded in `meta.dashaYear` (absent before 1.4.0 = Julian). Fixed mean lengths only: no "true" (solar-return) years. Mudda dasha (Varshaphala) is unaffected | Verified by test (scaling) |
| Sub-periods | Every level is split from its parent's actual start and end in proportion to its lords' years, so children tile the parent exactly whatever the year length | Verified by test |
| Vimshottari | Birth lord from the Moon's nakshatra; balance by the fraction of the nakshatra remaining; 120-year cycle; levels 1–2 stored, levels 3–5 (pratyantar, sookshma, prana) derived on demand (`vimshottariChildren`, `expandVimshottari`) | Verified: birth lord and balance for 5 examples in P.V.R. Narasimha Rao's textbook within 1.5 days (the book rounds to days; one printed lord is a known misprint); all 81 antardasha lords and starts for 4 charts within 3 h of PyJHora 5.0.6 (sidereal year, numbers only) |
| Yogini | Starting Yogini from (nakshatra number + 3) mod 8, remainder 1 = Mangala; antardashas proportional, starting with the mahadasha Yogini; 120 years from birth | Verified: all antardasha lords and starts for 4 charts within 3 h of PyJHora 5.0.6 |
| Chara (K.N. Rao) | Order from the Lagna, direct when the 9th sign from it is Aries, Taurus, Gemini, Libra, Scorpio or Sagittarius (so Aries, Leo, Virgo, Libra, Aquarius, Pisces lagnas run direct). Years = signs counted from the sign to its lord (zodiacally for Aries, Taurus, Gemini, Libra, Scorpio, Sagittarius, otherwise in reverse) − 1; 12 when the lord is in the sign; **no** +1 / −1 for an exalted / debilitated lord (Rao rejects it). Scorpio (Mars, Ketu) and Aquarius (Saturn, Rahu): one lord inside → count to the other; both inside → 12; both outside → a lord with company beats one alone, otherwise the higher longitude in its sign. Starts at birth; later cycles **repeat** the first cycle's years; 120 years. Antardashas: 12 equal parts starting from the next sign in the mahadasha sign's **own** direction (same 9th-sign rule), ending with the sign itself | Verified: years per sign for 5 of Rao's examples (Nixon, Rajiv Gandhi, Prince Charles, Elizabeth II, a 1967 chart), sequences where the lagna agrees, Elizabeth II's second cycle (Capricorn 1994–96), antardasha order (Exercise One; 1967 chart Sagittarius starts with Scorpio). Unequal company between the two lords: requires validation (K17) |

## Ashtakavarga (`ashtakavarga.ts`)

Client-safe since 1.5.0 (pure tables and arithmetic). Reference: P.V.R. Narasimha Rao, chapter 12
(charts 6, 7, 11, 12), transcribed in PyJHora's tests (`fixtures/ashtakavarga-books.json`).

| Item | Convention | Status |
| --- | --- | --- |
| Bindu tables | BPHS as tabulated by B.V. Raman: seven planets plus the Lagna as eighth contributor; Rahu and Ketu do not contribute. Totals Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39, SAV 337 | Verified: the book's BAVs for Sun, Mars, Mercury, Jupiter, Saturn (charts 6, 7) exactly. The book uses other rows for the Moon (from Moon, Mars, Jupiter) and Venus (from Mars) (K18); with those four rows swapped in, every book BAV, SAV (charts 6, 7, 12) and the whole chart 6 Prastaraka match |
| Prastaraka | For each planet's BAV, a 0/1 row per contributor (`computePrastaraka`) | Verified (chart 6, 56 rows, with the book rows) |
| Trikona Shodhana | In each trine group (Ar/Le/Sg, Ta/Vi/Cp, Ge/Li/Aq, Cn/Sc/Pi) subtract the group's minimum | Verified (example 40) |
| Ekadhipatya Shodhana | After Trikona, for Ar/Sc, Ta/Li, Ge/Vi, Sg/Pi, Cp/Aq: no change if either sign has 0 or both are occupied; both empty → equal both 0, else both the smaller; one occupied → the empty sign becomes 0 if the occupied has more or equal, otherwise the occupied count. Occupied = holds one of the seven planets **or the Lagna** (the book's chart 7 needs the Lagna). Rahu and Ketu are not counted: the examples do not settle them | Verified (chart 7 Pindas, all seven planets, and example 41–42) |
| Pindas | Rasi Pinda = Σ reduced bindus × rasi multiplier (Ar 7, Ta 10, Ge 8, Cn 4, Le 10, Vi 5, Li 7, Sc 8, Sg 9, Cp 5, Aq 11, Pi 12); Graha Pinda = Σ reduced bindus in each planet's sign × its multiplier (Sun 5, Moon 5, Mars 8, Mercury 5, Jupiter 10, Venus 7, Saturn 5); Shodhya = sum | Verified: book chart 7 (21 values) and chart 11 (77 / 75 / 152). PyJHora itself prints Jupiter 92 / 148 for chart 7; the book and this engine give 68 / 124 |
| Kakshya | Eight parts of 3°45′ per sign, lords Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon, Lagna; a transit is favourable in the kakshya when its lord gave a bindu in that sign of the planet's BAV (Prastaraka) | Checked (order agrees in several sources; no numeric worked example) |

## Yogas and doshas (`yogas.ts`)

Source: Mantreswara, *Phaladeepika*, tr. V. Subrahmanya Sastri, 2nd ed. 1950 (read on
wisdomlib.org; the OCR there is not proofread), cited as chapter.sloka. Every yoga carries
`id`, `rule` (as implemented), `source`, `status`, `evidence` (facts from the chart) and
`cancellation` (since 1.6.0; older saved charts lack them). Status "checked" means the rule is
taken from the cited verse and each branch is tested on constructed charts; no worked
horoscope with a stated yoga was available, so none is "verified". Detection is whole-sign
and yes/no: no strength, timing or results scoring.

Shared conventions:
- Benefics and malefics (2.27): malefics are the Sun, Mars, Saturn, Rahu, Ketu and the waning
  Moon; Mercury is malefic when in the same sign as any of them. Benefics: Jupiter, Venus,
  the waxing Moon, unafflicted Mercury. Waxing = Moon less than 180° ahead of the Sun (the
  text says only "waning Moon"; the 180° line is the engine's reading, K20).
- Aspect (2.23, full aspects only, by whole sign): all planets the 7th; Mars 4th and 8th;
  Jupiter 5th and 9th; Saturn 3rd and 10th. Rahu and Ketu are given no aspect (not in the verse).
- Conjunction = same sign.

| Yoga | Rule as implemented | Source | Status |
| --- | --- | --- | --- |
| Gaja Kesari | Jupiter in a kendra from the Moon (the verse: Moon in a kendra from Jupiter, the same thing). Jupiter's dignity, combustion and retrogression are listed as evidence, not applied | 6.14 | Checked |
| Shakata (dosha) | Moon in the 6th, 8th or 12th from Jupiter; cancelled when the Moon is in a kendra from the Lagna | 6.14 | Checked |
| Pancha Mahapurusha | Mars, Mercury, Jupiter, Venus or Saturn in its own or exaltation **sign**, in a kendra from the Lagna **or the Moon** (before 1.6.0: Lagna only, and by degree-based dignity) | 6.1–6.4 | Checked |
| Sunapha, Anapha, Durudhara | Mars–Saturn in the 2nd only, 12th only, or both from the Moon (Sun and nodes excluded; the text excludes the Sun and does not mention the nodes) | 6.5–6.6 | Checked |
| Kemadruma (dosha) | None of Mars–Saturn in the 2nd or 12th from the Moon; cancelled when one is with the Moon or in a kendra from the Lagna or the Moon. The verse says "a planet"; the engine counts Mars–Saturn as for Sunapha (K20) | 6.5 | Checked |
| Vesi, Vasi, Ubhayachari | Mars–Saturn in the 2nd only, 12th only, or both from the Sun; Shubha / Papa / mixed variant reported by the planets' nature | 6.8, 6.10 | Checked |
| Adhi | At least two benefics in the 6th–8th from the Moon (Mercury, Jupiter, Venus) or from the Lagna (also the waxing Moon). The text says "benefics" without a number | 6.42 | Requires validation (K20) |
| Amala | A benefic in the 10th from the Lagna or the Moon (the waxing Moon counts from the Lagna) | 6.19 | Checked |
| Lakshmi | The 9th lord and Venus each in own or exaltation sign and in a kendra or trikona from the Lagna | 6.21 | Checked |
| Saraswati | Jupiter, Venus and Mercury each in houses 1, 2, 4, 5, 7, 9 or 10; Jupiter in own, exaltation or naturally friendly sign. The verse's "strong" is not applied | 6.26 | Checked |
| Shubha / Papa Kartari | A benefic (malefic) in both the 2nd and the 12th from the Lagna | 6.8, 6.11 | Checked |
| Dharma-Karmadhipati | 9th and 10th lords in the same sign (or one planet ruling both), not in the 6th, 8th or 12th ("an auspicious house"; 2.36 calls 6/8/12 bad) | 6.37 | Checked |
| Harsha, Sarala, Vimala; Viparita Raja | Lord of the 6th / 8th / 12th in the 6th, 8th or 12th; Viparita Raja when any of the three holds. The text's alternative (that house with or aspected by malefics) is not applied | 6.57, 6.63, 6.65, 6.69 | Checked |
| Neecha Bhanga Raja | A planet in its debilitation sign whose sign lord or exaltation-sign lord is in a kendra from the Lagna or the Moon, or which is aspected by its sign lord | 7.26–7.30 | Checked |
| Raja Yoga | Kendra lord and trikona lord in the same sign or exchanging signs; or one planet ruling a kendra and a trikona (not the Lagna). No mutual aspect, no strength | none checked | Requires validation |
| Budha-Aditya | Sun and Mercury in the same sign; Mercury's distance from the Sun and combustion are reported. Not in Phaladeepika ch. 6–7. Because Mercury stays within about 28° of the Sun, this is very common (K7) | none checked | Requires validation |
| Chandra-Mangala | Moon and Mars in the same sign | none checked | Requires validation |
| Parivartana | Two of the seven planets each in a sign owned by the other | none checked | Requires validation |
| Kaal Sarp (dosha) | All seven planets within one half bounded by Rahu and Ketu (by longitude); type named by Rahu's house from the Lagna (Anant … Sheshnag, modern usage). No classical source | none | Requires validation |
| Manglik (dosha) | Mars in the 1st, 2nd, 4th, 7th, 8th or 12th from the Lagna, Moon or Venus (reported separately); no cancellations (no checked source for them). Unchanged | none checked | Requires validation |

Not implemented: the Bhava yogas of 6.44–6.69 other than Harsha, Sarala, Vimala (Chamara …
Musala, Avayoga … Daridra), whose conditions are general (occupation, aspect and lord
placement of every house); Duryoga reversal (6.70); Kahala and Parvata (6.35, garbled OCR);
Srikantha, Srinatha, Virinchi (6.28).

### Yogas from Raman's *Three Hundred Important Combinations* (`yogas-raman.ts`, 1.9.0)

Part I (1st ed. 1947), combinations 1–162. `source` gives the combination number. The copy used lacks
pp. 68–87 and 94–95, so 49 and 50–64 aren't implemented; 69 (Go) is read from the remarks on the next page.
Mahabhagya follows Phaladeepika 6.14–6.16, because the book omits "born by day" for men.

- 37 named yogas, and one Nabhasa yoga per chart. "Strong" means own, exaltation or natural friend's sign and not
  combust. The book leaves it open, so yogas that use it are "Requires validation", as is Amaranantha (three planets).
- Nabhasa: the shape (Akriti) prevails; then Ashraya; then Dala; the count of signs (Sankhya) applies last, and one
  sign is always Gola. A shape needs every named house occupied and no other. Vajra and Yava can't occur with whole signs.
- Lord-to-lord rules are false when one planet holds both roles, and Brahma is false when the benefic is itself the lord.
- Left out: rules needing Vaiseshikamsa, Gulika or Kala bala (134, 137, 141, 143, 144, 160, 162); ambiguous ones (47, 70, 74);
  32, which contradicts itself; rules true of half of all charts (121, 136 first form, 112 with one planet); 135; and
  readings on illness, build, lying and poverty (114–120, 148–157, 161). The library explains them.
- Checked against the book: 18 of its example charts (local mean time, Raman ayanamsa) show the yoga the book names
  (`yogas-raman.test.ts`). Five others (13, 44, 49, 85, 86) did not reproduce; the scan's dates
  and times are hard to read, so this is unresolved. Chart 29 (Gauri) meets the book's remarks but not its printed rule.
- Charts saved before 1.9.0 get these yogas from their stored positions (`yogasOf`).

## Matching (`matching.ts`)

Checked against Narada Purana, tr. G. V. Tagare, Purva-bhaga 56.34 (marriage), which gives
the rules but no points. Confirmed by tests: Varna by element and "groom not lower" (fn. 36–37);
the seven inimical yoni pairs (v. 507) are exactly the zero entries of the Yoni table; Gana
membership (v. 499–501); the three Nadi columns (fn. 38); the Bhakoot placements 2/12, 5/9, 6/8
(v. 503–504). Point values for Vashya, Tara, Yoni and Gana remain a convention: PyJHora 5.0.6
uses different tables (it agrees with us on Graha Maitri and Nadi for all 11,664 pada pairs
and differs on Vashya, Tara, Gana, Yoni, Varna and Bhakoot, K8).

Since 1.7.0 the result also carries:
- `notes`: Bhakoot 2/12 or 5/9 with the same or mutually friendly sign lords is acceptable
  (v. 504; score not changed, requires validation); 6/8 is never excepted; same sign with
  different nakshatras is excellent (v. 497); same nakshatra is contradictory in the text.
- `southIndian`, beside the 36 points (not added): Stree Deergha, count from the girl's
  nakshatra to the boy's, beyond nine agrees (v. 498–499: first nine highly inauspicious,
  second middling, third excellent; other software uses 7, 13 or 15), Checked. Mahendra (4th,
  7th, … 25th), Rajju (five groups, no ascending/descending refinement) and Vedha (numbers
  summing to 19, 28, 37): no source checked, Requires validation; they agree with PyJHora for
  all 729 nakshatra pairs.

The original summary:

Ashtakoota from the two Moon longitudes: Varna by element of the Moon sign (fire
Kshatriya, earth Vaishya, air Shudra, water Brahmin); Vashya by sign with Sagittarius and
Capricorn split at 15°; Tara counted both ways (remainders 3, 5, 7 bad); Yoni, Gana and
Vashya by fixed tables; Graha Maitri from natural relationships; Bhakoot bad for 2/12,
5/9, 6/8; Nadi 0 if same. Verdict thresholds 32 / 25 / 18.

### Marriage reading (`compatibility.ts`) and the 24 checks (`match-checks.ts`)

Both are returned by `POST /api/match` beside the 36 points (`analysis`, `checks`) and never change
the score or its verdict. Both charts use one ayanamsa and node type: the saved ones when two
unedited imports share them, otherwise Lahiri and the mean node.

- **Marriage reading.** Manglik, Nadi and Bhakoot exceptions, the 7th house and lord, Venus,
  Jupiter, D9 and planets placed over the other chart. Every finding carries its source (BPHS
  18, 29.30-37, 80.47-49; Phaladeepika 10, 2.27; Narada Purana 56.34) or shows "Common practice"
  when no text was checked. BPHS 80.47 counts Mars only in the 4th, 7th, 8th and 12th from the Lagna
  without a benefic, so it is narrower than the engine's `manglik` flag; 80.48-49 lifts it only
  when both charts have that form. Nadi exceptions are common practice.
- **24 checks.** The table of VedAstro's Match Checker (Good, Neutral, Bad). The first 15 follow
  `MatchReportFactory.cs` (MIT, Copyright (c) VedAstro, github.com/VedAstro/VedAstro), which follows
  B.V. Raman. The last nine aren't in its published source: they are written from the rule stated in
  its table, and require validation. Where a rule left a choice, the row's `reading` says so.
  Deliberate differences from VedAstro: the same Moon-sign lord is full Graha Maitram (its code
  falls through to Bad); Dina counts birth stars, as its own comment says (its code counts signs);
  Kuja Dosa gives exalted planets the exalted units and uses whole-sign houses; default ayanamsa
  Lahiri, not Raman. Compared with one published report (both Moons in Dhanishta 3): the 12 rows
  asserted in `compatibility.test.ts` agree, Graha Maitram differs as above.
  Yoni star sexes are the common list; Uttarashada (mongoose) is male here, and some lists call it female.
- Rows can disagree with the 36 points (for example Stree Deergha accepts a count of 9 here, more
  than 9 above; Vasya and Gana use different tables). The report says so.

## Traditional utilities (`traditional.ts`, client-safe)

| Item | Rule | Source | Status |
| --- | --- | --- | --- |
| Arudha padas A1–A12 | Count from the house to its lord, then the same number of signs from the lord; if that is the house itself take the 10th from it, if the 7th from the house take the 4th from the house. A12 is the Upapada. Scorpio and Aquarius use Mars and Saturn (K22) | BPHS (tr. R. Santhanam) 29.1–5, 30 | Checked; agrees with PyJHora on 58 of 60 padas (the two others are Scorpio/Aquarius houses where PyJHora picks the stronger of the two lords) |
| Tarabala | Count from the birth nakshatra to the transiting Moon's, inclusive; tara = count mod 9 (Janma … Atimitra); the 1st, 3rd, 5th and 7th are unfavourable | Narada Purana 56.21.286–287 | Checked; applying it to every round of nine and the tara names are the common reading (K21) |
| Chandrabala | Transiting Moon in the 1st, 3rd, 6th, 7th, 10th or 11th from the natal Moon, not obstructed (vedha table and Mercury exemption as for transits) | Narada Purana 56.20.272 | Checked |

Not implemented in Phase 7 (deferred): Muhurta for events (needs rules for
events, lagna shuddhi and many doshas; a large phase of its own), Dasha Sandhi (no agreed
definition of the junction span found), Pancha Pakshi and Ghataka Chakra (no source available here).
Numerology isn't a Jyotisha calculation and takes no part in the charts; the Lo Shu grid has its own page and rules (docs/lo-shu.md).

## Transits and annual chart (`predictive.ts`)

| Item | Convention | Status |
| --- | --- | --- |
| Transits | Positions at one moment; houses counted by sign from the natal Lagna and Moon | Checked |
| Transit bindus | For the seven planets: bindus of the transit sign in the planet's own natal BAV, natal SAV of the sign, kakshya lord and whether it gave a bindu (Prastaraka). Natal Ashtakavarga recomputed from the natal signs | Verified by test (consistency with the natal tables) |
| Vedha | Houses from the natal Moon, favourable → obstructing: Sun 3→9, 6→12, 10→4, 11→5; Moon 1→5, 3→9, 6→12, 7→2, 10→4, 11→8; Mars, Saturn, Rahu, Ketu 3→12, 6→9, 11→5; Mercury 2→5, 4→3, 6→9, 8→1, 10→8, 11→12; Jupiter 2→12, 5→4, 7→3, 9→10, 11→8; Venus 1→8, 2→7, 3→1, 4→10, 5→9, 8→5, 9→11, 11→3, 12→6 (Gochara Phaladeepika ch. 22 and Pulippani agree; nodes from Pulippani). Any other transiting planet (nodes included) in the obstructing house causes vedha, except Sun↔Saturn, Moon↔Mercury, and the Sun on Venus. Vipareeta vedha not implemented (the available text is unreliable) | Table checked against two sources; which planets can obstruct (nodes) requires validation (K19) |
| Next sign change | First exact ingress after the moment (`findSignIngresses`), retrograde re-entries included; Ketu = Rahu's instant, opposite sign | Verified by test (on the boundary; hourly check for the fast bodies) |
| Sade Sati periods | Continuous stretches with Saturn in the 12th, 1st or 2nd sign from the natal Moon, from exact Saturn ingresses, within 10 years before and 30 years after the moment; a retrograde exit and re-entry starts a new stretch (no merging); `clippedStart` / `clippedEnd` mark window edges | Verified by test (daily scan) |
| Sade Sati | Saturn in the 12th (rising), 1st (peak) or 2nd (setting) from the natal Moon sign | Checked |
| Kantaka / Ashtama Shani | Saturn in the 4th / 8th from the natal Moon | Checked |
| Varsha pravesh | Moment the sidereal Sun returns to its natal longitude (`findSunLongitude`, 1 ms) | Verified by test (≤ 0.05″) |
| Muntha | Natal ascendant sign + completed years | Checked |
| Mudda dasha | First lord from (nakshatra number + age − 2) mod 9 counted from Ketu; Vimshottari proportions of a 365.25-day year | Checked |

## Predictions (`prediction/`, engine 1.8.0)

Rule-based, deterministic and explained. No statistics, no AI. Four layers, each pure:

| Layer | File | Does |
| --- | --- | --- |
| Facts | `facts.ts` | Chart → whole-sign houses from the Lagna, sign lords, occupants, full aspects (Phaladeepika 2.23), benefics (2.27), dignity, combustion, navamsa signs, yogakarakas |
| Catalogue | `catalogue.ts` | Rules as data: id, category, kind (`natal`, `dasha`, `dasha-relation`, `transit`), effect (supportive, obstructive, change), weight 1–3, text, source, status |
| Interpreter | `evaluate.ts` | Conditions → holds + evidence; period significators; transit target signs |
| Engine | `engine.ts` | Natal promise; Vimshottari antardashas × transit intervals; scoring; ranking |

Scoring:

- **Natal promise** = Σ weights of supportive rules that hold − Σ weights of obstructive rules that hold.
- **Windows.** For each antardasha in the requested range, every period rule matching the mahadasha lord or the antardasha lord adds ±weight, multiplied, where the rule asks, by the lord's dignity factor (Phaladeepika 20.30: exalted 1, moolatrikona ¾, own ½, friend ¼, enemy and debilitated 0). One planet ruling both levels counts once. A window needs at least one supportive period rule with points above 0; transits time the event but never make one alone (Phaladeepika 10.14 times marriage by Jupiter's transit *within* the significator's period).
- The antardasha is cut at every transit sign change inside it (`findSignIngresses`, the same ingress search the Transits page uses); each piece adds ±weight for every transit rule active over it. The best piece is reported with its antardasha's dates, and `peakStretches` says how many pieces tie.
- Windows are ranked by score, then date. The score is a sum of editorial rule points: it ranks windows within one chart and is **not a probability**.
- Change rules (career: a period lord in the 6th, 8th or 12th, Phaladeepika 20.14, 20.28) are listed separately, not scored.
- Career also reports the profession indicator of Phaladeepika 5.1: the lord of the navamsa occupied by the 10th lord, from the Lagna and from the Moon (keywords paraphrased from 5.2–5.8).
- When two transit rules describe the same planet over the same signs in one chart (Venus as the 7th lord), it is counted once and a note says so. The Moon is never used as a transiting planet (it changes sign every 2–3 days).

API: `POST /api/predictive {kind: "predictions", input, options, from?, to?, categories?}` → `PredictionReport`. Default range: now to 20 years later; at most 60 years.

Validation: tests construct charts for each natal rule, recompute every transit claim in every window from the ephemeris, check that period claims name the window's own dasha lords, and check that each score equals the sum of its components. No outcome data was used: the weights and the ranking are untested against real lives (K23).

## Birth time rectification (`rectification/`)

Built on the same ephemeris, houses, divisional charts and Dashas; KP cusps (Placidus, Krishnamurti ayanamsa) exist only here. Rules, sources, limits and results on known birth times: [birth-time-rectification.md](birth-time-rectification.md).

## Known issues

Found in the Phase 0 audit. The regression snapshots record the output, so each fix
shows as a reviewed diff.

| ID | Issue | Status |
| --- | --- | --- |
| K1 | Exaltation was checked by whole sign before moolatrikona (Moon in Taurus 3–30°, Mercury in Virgo 15–30° reported "exalted") | Fixed in 1.1.0 |
| K2 | Rahu and Ketu were always flagged retrograde, although the true node moves direct on some days (98 days in 2020) | Fixed in 1.1.0 |
| K3 | The zone database gives IST (or Madras railway time before 1906) for all of India, while Bombay and Calcutta kept their own city times for decades after 1906; exact offsets and dates are not in the database | Mitigated in 1.1.0: warning plus local mean time; the user can enter a fixed (fractional) offset |
| K4 | `/api/match` described "both Manglik" as a full cancellation | Fixed in 1.1.0: neutral wording. Convention kept: Manglik = Lagna or Moon (Venus is reported per person but not counted), because counting all three references would flag most charts |
| K11 | A longitude crossing can be missed when two crossings fall within one scan step (target within a fraction of a degree of a station) | Fixed in 1.5.0: station-aware sampling (residual: true-node micro-loops under 0.06″) |
| K5 | Dasha year length was fixed at 365.25 days | Fixed in 1.4.0: option `dashaYear` (default unchanged) |
| K6 | Chara dasha: whether to apply +1 / −1 for an exalted / debilitated lord; antardasha direction | Resolved in 1.4.0 against K.N. Rao's text: no +1 / −1 (he rejects it; his examples confirm). Fixed: antardashas now run in each sign's own direction (they followed the mahadasha direction); the second cycle now repeats the first cycle's years (it used 12 − first, the Parashari rule); Scorpio/Aquarius dual lords now follow Rao (company, then degree; it used planet count and exaltation) |
| K7 | Yoga detection had no sources, evidence or tests; Budha-Aditya fires whenever the Sun and Mercury share a sign | Partly fixed in 1.6.0: rules from Phaladeepika with sources, evidence and tests; Pancha Mahapurusha now also from the Moon (6.4). Open: Budha-Aditya, Chandra-Mangala, Raja Yoga, Parivartana, Kaal Sarp and Manglik have no checked source; no strength qualifications |
| K8 | Ashtakoota tables (Vashya, Yoni, Gana) not yet checked against a named source; no Nadi or Bhakoot exceptions | Partly resolved in 1.7.0: Varna, yoni enemies, Gana membership, Nadi columns and Bhakoot placements checked against Narada Purana 56.34; Bhakoot exception reported as a note. Open: the point values of Vashya, Tara, Yoni and Gana (no text gives them; other software differs); whether the Bhakoot exception should restore the 7 points |
| K9 | The Saptavarga view highlighted any varga sign equal to D1 as "vargottama" (classically a D9 term) | Fixed in 1.2.0: only D9 is highlighted |
| K10 | No degree-based aspect strength; whole-sign houses only | Fixed: Bhava Chalit and base drishti in 1.2.0; special aspects in 1.3.0 (verified through Drik Bala) |
| K12 | Inside the polar circles the ascendant could be the setting point of the ecliptic, 180° from the true ascendant (Tromsø, 21 Dec 1985 10:00: Scorpio instead of Taurus) | Fixed in 1.2.0 |
| K13 | Charts saved in the browser are not recalculated when the engine changes, so a chart saved before 1.2.0 keeps any error fixed since (such as K12) and has no `bhavaChalit`. `meta.engine` records the version that made it | Open: needs a decision on recalculating saved charts. Since 1.3.0 the Shadbala page says when a saved chart is too old to have strength |
| K14 | Moolatrikona in Saptavargaja: the engine uses the BPHS degree ranges (as for dignity since 1.1.0); V.P. Jain's example counts the whole sign, giving 15 virupas more to a planet in the rest of its moolatrikona sign (Sun in Leo 26°, Mercury in Virgo 20.5° there) | Open: convention decision |
| K15 | Yuddha Bala (planetary war) is not applied. The magnitude rule ((Σ of Sthana, Dig and part of Kala) difference ÷ disc-diameter difference) roughly reproduces Jain's ±0.8, but the rule for the winner could not be established (Jain's winner, Jupiter, has the smaller sum) | Open: needs a reference |
| K16 | Cheshta Bala uses modern mean longitudes; classical worked examples use Surya Siddhanta mean longitudes, which differ by about 4 virupas for Mercury and 1 for Venus | Documented convention; a Surya Siddhanta option could be added if wanted |
| K17 | Chara dasha, Scorpio/Aquarius with both lords outside and both with company: Rao's text gives the case of one companion each (higher degree wins); the engine also uses degree when the numbers of companions differ (e.g. Tromsø 1985: Rahu with one planet beats Saturn with two). Changes the years of that sign | Requires validation |
| K18 | Ashtakavarga bindu tables: the engine uses BPHS as tabulated by B.V. Raman. P.V.R. Narasimha Rao's book (and PyJHora) use different rows: Moon from Moon 1,3,6,7,9,10,11 (engine 1,3,6,7,10,11), Moon from Mars 2,3,5,6,10,11 (engine adds 9), Moon from Jupiter 1,2,4,7,8,10,11 (engine 1,4,7,8,10,11,12), Venus from Mars 3,4,6,9,11,12 (engine 3,5,6,9,11,12). Totals are the same. Sources describe Parashari and Varahamihira tables differing in the Moon and Venus vargas | Open: convention decision (table unchanged; the book variant is used only in tests) |
| K19 | Gochara vedha: whether Rahu and Ketu can obstruct, and Ketu's extra 10th house in Pulippani (no pair given) | Requires validation: nodes obstruct; the 10th is ignored |
| K20 | Yoga readings where the text is not explicit: Adhi needs two benefics (text: "benefics"); Kemadruma is cancelled only by Mars–Saturn (text: "a planet"); the Moon is waxing when under 180° ahead of the Sun; Rahu and Ketu cast no aspect | Requires validation |
| K21 | Tarabala: Narada Purana 56.21.286 names only the birth asterism and the 3rd, 5th and 7th; extending this to every round of nine, and the tara names, follow common practice | Requires validation |
| K22 | Arudha padas of Scorpio and Aquarius use Mars and Saturn; BPHS 29 gives no rule for a second house lord (PyJHora uses the stronger of Mars/Ketu and Saturn/Rahu) | Requires validation |
| K23 | Prediction weights (1–3) are editorial, not from the texts, and uncalibrated: no outcome data | Requires validation (needs a labelled data set) |
| K24 | Phaladeepika 10.14 takes the *strongest* of Venus, the Moon and the 7th lord's sign and navamsa lords; the engine counts all four (MAR-D-02). Phaladeepika 10.12's navamsa alternative for the Venus and 7th-lord transits is not applied. The profession indicator should use the stronger of the Lagna and the Moon; both are shown | Requires validation (choice of strength measure) |
| K25 | Dignity factor (Phaladeepika 20.30): neutral signs get ¼ (the text names only friend ¼ and enemy 0); the text's reversal for malefics and the nodes' results by association (20.39, 20.53) are not applied. "Weak" lord = debilitated, enemy sign or combust | Requires validation |
| K26 | Unsourced rules CAR-N-03 (benefic on the 10th) and CAR-D-04 (period of a planet in the 10th) follow common practice | Requires validation |
| K27 | Moon-relative transit rules (CAR-T-*) ignore gochara vedha and Ashtakavarga bindus; transits use the chart's ayanamsa and node type | Requires validation |
