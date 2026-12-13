# Lagna360 and Kalyan: chart experience compared

Studied on 13 December 2026 in a signed-in Lagna360 account, by using the pages rather than from screenshots. Only design patterns were taken: no text, images, code or numbers were copied.

**Seen:** dashboard, Ashtakavarga, Shadbala, divisional charts, dashas, transits, Panchang, Muhurta.
**Not seen:** Shadow Planets, Historical Chart Matches, Relationship Match, paid reports, rectification tools, the phone layout.

## Short answer

Lagna360 explains strength well: a headline, a graph, then the numbers. Kalyan calculated more, but showed nearly all of it as grey tables, and its kundlis could not be tapped. Kalyan now has the same "answer first, graph next, numbers last" order on every chart page, and its kundli is the centre of the experience, which Lagna360's is not.

## Page by page

| Area | Lagna360 | Kalyan before | Kalyan now |
| --- | --- | --- | --- |
| Birth and divisional charts | Plain North/South kundli with notes; pointing at it does nothing | The same, with a table | Tap or tab to any house or planet for sign, nakshatra, dignity, rulership, aspects and strength; aspected houses light up; North, South or round zodiac; planets, degrees or bindus |
| Comparing charts | Birth and transit charts side by side | None | Any divisional chart, or any saved kundli, side by side; one selection marks both; a table says which signs and houses agree |
| Ashtakavarga | Bar graph, heatmap, strongest and weakest houses | Three tables | Graph, kundli and heatmap joined by one selection; per planet; shows which of the eight sources gave each bindu |
| Shadbala | Actual and required bars, radar per planet, heatmap, advice | Four tables | One bar per planet with its own minimum marked, six-part breakdown, heatmap, house strength graph |
| Dashas | Selected-period summary and drill-down lists | Expandable table | Timeline drawn to scale with a Now line, opening level by level, above the same table |
| Transits | Two charts and a table | Table | Birth planets inside and today's sky outside on one zodiac; pick a planet to compare now with birth |
| Planets and houses | Tables and notes | Tables | Cards with degree, pada, dignity and bindus; the table is still there |
| Aspects | Not seen as its own page | Table | Planet by house grid |
| Divisional dignity | Not seen | Sign names only | Grid coloured and marked by dignity, for 7 or 16 charts |
| Panchang at birth | Live timelines for each limb | Table | Moon as it looked, and how much of each limb had passed |
| Life prediction | Not comparable | Table of scored windows | The same windows on a timeline |
| Daily Panchang and Muhurta | Full pages | None | Pages `/panchang` and `/muhurta`: a sunrise-to-sunrise timeline, and the day graded with reasons. Event dates (weddings and so on) are still missing |

## Patterns adopted

1. One plain sentence with the answer before any graph.
2. Strongest, weakest and how many meet the mark, as small tiles.
3. Named reference lines (average, minimum) instead of bare bars.
4. Heatmaps for "every planet, every house".
5. A Now line wherever time is drawn.
6. Details on demand, with the full numbers one tap away.

## Weak points avoided

- Lagna360's bindu bars start at 17, which makes small differences look large. **Every Kalyan bar starts at zero.**
- The same planet is called "Strong" in one place and "Adequate" in another. Kalyan uses one set of limits everywhere (`lib/viz/read.ts`).
- Its Shadbala grades above the minimum have no stated source. Kalyan only says whether the BPHS minimum is met, and by how much.
- Its graphs are not linked to the kundli. Kalyan's share one selection.
- Some values can only be read by pointing. In Kalyan everything in a tooltip is also in the panel or table.

## Kalyan's visual system

- **One colour per planet** everywhere (`lib/viz/planets.ts`), always with its name or abbreviation. Nine colours cannot all be told apart by colour-blind readers, so colour is never the only sign.
- **Strong, average and weak** always carry an icon and a word or number.
- **Heatmaps** use one gold scale, light to dark.
- Warm white panels, gold line work and a slight rise on entry, which is switched off for people who ask for less motion.
- Graphs are small hand-built SVG and HTML. No chart library is loaded.

## Accuracy

No calculation was changed. Components only read values the engine already returned; `lib/viz/__tests__/read.test.ts` checks that positions, houses, divisional signs, moon phase and limits match it. Two things are worked out for display from those values: dignity in divisional charts, which uses sign and natural friendship only (stated on the page), and the share of the Moon that is lit, from the Sun–Moon angle.
