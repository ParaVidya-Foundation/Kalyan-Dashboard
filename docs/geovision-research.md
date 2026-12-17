# GeoVision / Parashara's Light 9: research notes

Date: 2026-12-17. Purpose: learn how a mature desktop Jyotisha program helps users with terminology, and use those ideas in Kalyan's [Vedic Astrology Library](knowledge-library.md).

## How it was studied

The owner gave permission to inspect the installation at `C:\GeoVision` and its documentation. Rules followed:

- Read-only. Nothing was installed, run, changed or deleted.
- Only the plain HTML manual and the folder layout were read.
- No decompiling and no attempt to decode protected or encoded files. Licensing and DRM were not touched.
- No text, data or code was copied into Kalyan. Kalyan's entries were written from scratch and cite public references (see `lib/library/sources.ts`).

### Not opened, and why

| Item | Reason |
|---|---|
| `PL9/classics/*` (BPHS, Hora, Saravali, Garga and others) | Stored in an encoded format. Decoding it would mean extracting a protected database. Only the first bytes of each file were glanced at to see whether it was plain text; one small file was plain English, and it was not used. |
| `PL9/Export` and saved birth-data files | Likely hold real people's birth details. Private data, not needed. |
| `GeovisionCharts`, the celebrity chart collections and `pdfprintouts` | Chart data and generated reports, not documentation. |
| `PL9.exe`, DLLs, `Res61`, `Resources`, `Atlas4` data, `sweph200` | Program code and data files. Not documentation, and copying from them is not allowed. Swiss Ephemeris is also AGPL or commercially licensed, which Kalyan avoids. |

## What the program offers for learning (from the manual, `PL9/Res1/Manual/*.htm`, 88 pages)

1. **A dictionary of Sanskrit terms**, opened with F3 from anywhere and printed as an appendix to the manual. Each headword gets a short gloss.
2. **Help inside the worksheet**: a toggle shows a help line for whatever is under the cursor.
3. **Click-sensitive charts**: clicking a planet, sign or house opens a short description of it.
4. **Description folders by type**: Bhava, Drekkana, Graha, Karana, Lagna, Nakshatra, Navamsha, Rashi, Tithi, Vaar (weekday), Varna and Yoga. Text for a factor is looked up by type and value.
5. **Classical References menu**: the classic texts, and a "1001 Yogas" list with an "only if applicable" filter that shows just the yogas present in the open chart.
6. **User-defined yogas**: users can add their own yoga rules in text files under `Useryoga/`.
7. **Learning lessons**: guided lessons alongside the reports.
8. **What-if tools**: Change Time and Change Location, to see how a chart moves.

## What Kalyan took from this, as ideas only

| Idea | How Kalyan does it |
|---|---|
| Dictionary from anywhere (F3) | The `Term` component gives an infotip on hover, tap or focus anywhere in the app, and links to the full entry. The library has search with typo tolerance and spelling folding, plus A–Z browsing. |
| Description folders by type | Entries are grouped into 21 categories. The graha, rashi, bhava, nakshatra and varga entries are generated from Kalyan's own engine tables, so they always match the charts. |
| Click-sensitive charts | Not built yet. `Term` is ready to wrap chart labels and table headings. Suggested next step. |
| "Only if applicable" yogas | Not built. Each yoga entry could later show whether it is present in the user's saved chart. |
| User-defined content | The editor at `/education/library/admin` (with the `library.manage` permission) lets admins add, change and hide entries, with drafts, revisions and an audit log. |
| Classical references | Each entry lists its sources with the text, chapter and verse, marks whether that locator has been checked, and keeps classical, commentary, tradition and modern sources apart. |

Things Kalyan does that the manual does not describe: a visible review status on every entry (draft, uncertain, reviewed), an "uncertain or disputed" warning box, backlinks ("Mentioned in"), bookmarks and recently viewed, and shareable search URLs.

## Coverage check

The manual's dictionary headword list was used only as a checklist, to see which common terms the library was missing. No definitions were taken from it. Gaps it showed that are still open: more yogas, Tajika (annual chart) terms, Ashtakavarga detail, KP terms and Prashna.

## Suggested next steps

1. Wrap chart labels, the Panchang page and report headings in `Term`.
2. On each yoga entry, show "present in your chart" for signed-in users with a saved chart.
3. Have an astrologer review entries and check chapter and verse numbers against printed editions, then mark them `reviewed` in the editor.
