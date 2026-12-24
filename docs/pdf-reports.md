# PDF Report Centre

`/ai/pdf` makes PDF reports from a kundli: full, career, wealth, health, marriage, gemstone, numerology, Lo Shu, dasha, transits, yearly, yogas and match making. Any of them can be joined in one file.

## How a report is made

1. `lib/reports/client.ts` collects what the chosen reports need from the existing services (chart, predictive, matching, numerology). There is no second calculation anywhere.
2. `lib/reports/chapters.ts` and `build.ts` turn the results into chapters (`doc.ts` lists the kinds of block).
3. `lib/reports/pdf.ts` draws the chapters with pdf-lib, in the browser. The text is real text, so the file can be searched.

The file is never uploaded.

## The file

- **Cover:** page 1 of every report is `public/images/report-cover.jpg`, the picture of the original cover PDF, byte for byte. Nothing is written on it. Page 2 is the title page with the name and the chart.
- **Finding the way:** contents with chapters and sections, all linked; the same as bookmarks; "Contents" at the foot of each page leads back. Page numbers count the cover, so they agree with the PDF reader.
- **Size:** fonts hold only the letters in use, everything but the pictures is compressed without loss, the logo is stored once. The cover is already a compressed picture; packing it again would only make it blurry.
- **Names:** names and places stay as typed. They may be in Devanagari, Bengali, Telugu or Tamil (fonts `noto-*.ttf`). A name in any other script is left out.
- **Check:** `check.ts` opens the finished file with pdf.js and reads every page: count, page numbers, fonts, links, contents, bookmarks and size. A file with a fault is not offered. If a browser can't run pdf.js, the report is offered without the word "checked".

## Languages
A report can be made in English (the original), Hindi, Bengali, Marathi, Telugu or Tamil. The choice is separate from the language of the site and is remembered on the device. "Preview" shows the translated report before anything is created or saved.

- **Order of work:** `buildDoc()` always writes the English report. `translateReport()` (`language.ts`) translates the finished report, and `drawReport()` draws it. An English report skips the middle step. Changing the language in the preview calculates nothing again.
- **No machine translation at run time:** the texts are a fixed list, `locales/reports/<language>.json`, on top of the site's own `locales/<language>.json`. Numbers, names and planets are put into fixed sentences. A sentence without a translation stays English, and the preview says so.
- **Terms:** Sanskrit terms keep their usual form in each language (Lagna, Navamsha, Mahadasha). Text sources and verse numbers stay.
- **Letters:** `shaper.ts` joins the letters. It corrects five faults of fontkit (`mend`), without which Bengali "Chandra" and other joined letters come apart. On 2026-12-24 every syllable of the texts was compared with the drawing of a browser. Repeat that after changing a font or fontkit.
- **Charts:** in a translated chart the planets' names are placed by their real width (`placesFor` in `pdf.ts`). English keeps its fixed places.
- **Adding a text:** write it in English in the chapter, run `language.test.ts`, and add the phrases it names to all five files.
- **Not done:** no native speaker or astrologer has reviewed the translations.

## Readings

- `lib/reports/texts.ts` holds our own short wording of the Phaladeepika with its verses. Every reading in the PDF names the chart fact it rests on and its source. A rule without a checked text says "Common practice" or "no text checked".
- Health and gemstones are shown as tradition only, with a note. There is no diagnosis, no prediction of death and no promise.
- The wording has not been reviewed by an astrologer yet.
- Raise `REPORTS_VERSION` in `lib/reports/catalog.ts` when a rule or text changes. Older entries in the history then say that the rules have changed.

## History

`pdf_reports` (migration `20270107100000_pdf_reports.sql`) keeps the kind of report, the birth details, the options and the number of pages, so that a report can be made again. Not the PDF. Each row can be read by its owner only; the newest 60 are kept; it goes with the birth data and is part of the account export. Until the migration is applied, reports still work and the history says that it isn't available.

## Checks

- `npx vitest run lib/reports lib/server/__tests__/pdf-reports.test.ts`; set `REPORTS_OUT=<folder>` to keep the PDFs.
- `npx tsx scripts/pdf-shots.mts file.pdf outDir` draws the pages as pictures.
- `e2e/reports.spec.ts` covers the page in a browser.
