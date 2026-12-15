## Kalyan Dashboard – Vedic Astrology Platform

Kalyan is a Vedic astrology web app built on the Next.js App Router. It includes a precise astrology engine (planets, divisional charts, dashas, Ashtakavarga, yogas, Panchang, matching, transits, Varshaphala), North/South Indian chart diagrams, AI-assistant surfaces, education and research sections, and a storefront.

---

## Technology Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS with shadcn/ui primitives, and Framer Motion
- **State:** Zustand. Charts are persisted in the browser's localStorage.
- **Validation:** zod, for every API request body
- **Astronomy:** [`astronomy-engine`](https://github.com/cosinekitty/astronomy) (MIT, pure JavaScript, no native binaries)
- **Places:** [`all-the-cities`](https://github.com/zeke/all-the-cities) (GeoNames, CC BY 4.0) and [`@photostructure/tz-lookup`](https://github.com/photostructure/tz-lookup), both offline
- **Tests:** Vitest

---

## Astrology Engine (`lib/astro/`)

The engine is pure TypeScript and runs on the server inside the API routes. It makes no external calls.

| Module | What it computes |
| --- | --- |
| `ephemeris.ts` | Geocentric apparent planetary longitudes and speeds on the true ecliptic of date. Mean and true (osculating) lunar nodes, ascendant and MC from GAST, and sunrise and sunset. |
| `ayanamsa.ts` | Lahiri (default), Raman, KP and Fagan/Bradley. Uses Swiss-Ephemeris-style epoch definitions with IAU 1976 precession and nutation, so the result is the true ayanamsa. |
| `time.ts` | Converts local birth time to UTC through the IANA tz database. Handles historical offsets and DST: times in a DST gap move forward, and ambiguous times take the earlier instant. |
| `chart.ts` | `computeBirthChart()` builds the full `BirthChart`. It includes dignities, combustion, retrogression and whole-sign houses. |
| `varga.ts` | D1–D60 vargas following BPHS rules. |
| `dasha.ts` | Vimshottari (maha and antar stored; pratyantar derived with `withPratyantardashas`), Yogini, and Chara dasha (K.N. Rao method). |
| `ashtakavarga.ts` | Parashari BAV for the seven planets and SAV (total 337). |
| `yogas.ts` | Major yogas and Manglik dosha, judged from both Lagna and Moon. |
| `matching.ts` | Ashtakoota (Guna Milan) matching out of 36 points. |
| `predictive.ts` | Transits over the natal chart with Sade Sati, and Varshaphala (solar return, Muntha, Mudda dasha). |
| `schema.ts` | zod schemas shared by the API and the forms. |

**Accuracy.** The engine was checked against the Swiss Ephemeris on 300 random charts dated 1850–2100:

- Sun under 5″, other planets under 15″.
- Ascendant under 4″, MC under 2″.
- Ayanamsa and mean node under 0.5″.
- Moon within about 10″ up to 2050. The error grows after that because future ΔT is unknown.

The Swiss Ephemeris is AGPL-licensed, so it is used only for verification and is not bundled with the app.

Run the engine tests with `pnpm test`.

---

## API Routes (`app/api/*`, Node.js runtime)

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/kundli/generate` | POST | `{ input, options? }` returns a `BirthChart` |
| `/api/places?q=varanasi` | GET | City search, returning lat/lon, IANA timezone and state/country |
| `/api/match` | POST | Ashtakoota matching for two birth inputs |
| `/api/predictive` | POST | `{ kind: "transits", input, options?, at? }` or `{ kind: "varshaphala", input, options?, year }` |

Invalid input returns `400` with zod issue details. The browser talks to these routes through per-domain clients in `lib/services/` (facade: `astroAPI` in `lib/api.ts`). Module boundaries and the plan for splitting them into services are in [`docs/architecture.md`](docs/architecture.md); the performance audit is in [`docs/performance-audit.md`](docs/performance-audit.md).

---

Book AI Chat (`/api/books/*`) answers from uploaded books. Setup, staging and commands: [docs/book-chat.md](docs/book-chat.md).

## Application Structure

- `app/charts/*`: D1–D60, planets, houses, aspects, yogas
- `app/dasha/*`: overview, Vimshottari, Yogini, Chara, Varshphal
- `app/calculations/*`: Ashtakavarga, Saptavarga, shadow planets (upagrahas), transits. Shadbala is not implemented yet.
- `app/match-making/*`: matching form and report
- `app/KundliCloud`: charts saved in this browser
- `app/paper-view`: printable chart summary
- `app/ai/*`, `app/education/*`, `app/research/*`, `app/store/*`: AI, learning, research and store sections
- `components/astro/*`: chart guard, place search, data tables and the views used by the pages above
- `components/charts/*`: SVG North and South Indian charts and the chart switcher

The AI chat surfaces are still UI-only, with mocked responses. There is no authentication or database yet, so users' charts live in localStorage only.

---

## Development

Prerequisites: Node.js 22 (see `.nvmrc`) and pnpm 8.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # engine tests
pnpm typecheck
pnpm lint
pnpm build && pnpm start
```

---

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Recommended in production | Canonical site URL used for metadata, sitemap, robots and JSON-LD, e.g. `https://yourdomain.com`. On Vercel it falls back to the production domain, then the deployment URL. |
| `RECAPTCHA_SECRET_KEY` | Only once a route calls `verifyRecaptcha` (none does yet) | Server-side verification in `lib/recaptcha.ts`. In production a missing key **rejects** requests rather than silently skipping the check. |
| `NEXT_PUBLIC_CHART_SERVICE_URL`, `NEXT_PUBLIC_PLACES_SERVICE_URL`, `NEXT_PUBLIC_MATCHING_SERVICE_URL`, `NEXT_PUBLIC_PREDICTIVE_SERVICE_URL` | No | Point one domain's API calls at a separate service. Leave them unset to use this app's own `/api/*` routes. |

Keep secrets in `.env.local` locally (git-ignored) and in the Vercel project settings in production.

---

## Deploying to Vercel

1. Import the repository in Vercel. The Next.js framework is detected automatically, and `vercel.json` makes Vercel install with `pnpm install --frozen-lockfile`.
2. Set the Node.js version to 22.x. `package.json` `engines` already requests it.
3. Add the environment variables above.
4. Deploy. `vercel.json` places functions in `bom1` (Mumbai) and gives API routes 15 s and 1 GB of memory. Change the region if your users are elsewhere.

Preview deployments are marked `noindex` through `app/robots.ts`, and only production is indexable.

---

## Security

- CSP and security headers are set in `next.config.js`.
- HTTP requests are redirected to HTTPS by `middleware.ts` when the app is self-hosted. Vercel already serves HTTPS.
- All API input is validated with zod. The API routes hold no secrets and make no outbound calls.

---

## Attribution

City data comes from [GeoNames](https://www.geonames.org/) (CC BY 4.0) via `all-the-cities`.

## License

Private project. All rights reserved. Unauthorized copying, modification, or distribution of this codebase is prohibited.
