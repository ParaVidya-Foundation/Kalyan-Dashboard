# Kalyan Dashboard: Module Architecture

This document maps the independent functional modules in the codebase and the interfaces between them. Modules are separated so that each can later become its own backend service without touching the UI. Nothing here is deployed as a separate service yet; everything still ships as one Next.js app.

## Layers

```
Browser (React client components)
  components/astro, components/charts, forms, pages
        │  only through typed clients
        ▼
lib/services/*        per-domain HTTP clients (base URL per service, default: same origin)
        │  HTTP + JSON (zod-validated contracts)
        ▼
app/api/*             thin route handlers: parse → call module → JSON
        │
        ▼
lib/astro/*, lib/places.ts   pure calculation modules (no React, no Next, no I/O except city data)
```

Boundary rule: client code (`app/**/*.tsx`, `components/**`, `hooks/**`, `lib/store.ts`, `lib/services/**`) must not import the server-only modules (`chart`, `ephemeris`, `ayanamsa`, `predictive`, `prediction/engine`, `matching`, `yogas`, `places`) as values. This is enforced by `@typescript-eslint/no-restricted-imports` in `.eslintrc.json`. Type-only imports are allowed. The rule keeps the ephemeris (astronomy-engine) and the 140k-city database out of browser bundles, and it is the seam where those modules become services. The engine's support modules `version`, `errors`, `options`, `chart-id`, `relationships`, `houses`, `drishti`, `varga`, `shadbala`, `ashtakavarga` (pure tables and arithmetic, type-only imports; client-safe since engine 1.5.0, for the Shodhana and Prastaraka tables), `traditional` (Arudha padas, Tarabala, Chandrabala; engine 1.7.0) and `mean-elements` are client-safe.

Calculation conventions, validation status and known issues: [astro-conventions.md](astro-conventions.md). Engine development progress: [astro-progress.md](astro-progress.md).

Client code may use the small pure helpers directly: `constants`, `math`, `time` (formatting and validation), `dasha` (period lookup and lazy expansion down to prana), `varga` and `types`.

## Modules

| Module | Files | Responsibility | Depends on | Interface (input → output) | Tests |
| --- | --- | --- | --- | --- | --- |
| **Birth-data processing** | `lib/astro/time.ts`, `lib/astro/schema.ts` | Validate birth input; local time + IANA zone → UTC instant (DST gaps and overlaps, historical offsets); Julian day | none (uses `Intl`) | `BirthInput` → `Date` (UTC) / `ChartInputError` | `engine.test.ts` (time zones) |
| **Places / geocoding** | `lib/places.ts`, `app/api/places` | City search → coordinates, region, IANA zone | `all-the-cities`, `@photostructure/tz-lookup` | `GET /api/places?q` → `{ results: PlaceResult[] }` | smoke-tested via API |
| **Ephemeris** | `lib/astro/ephemeris.ts`, `lib/astro/ayanamsa.ts` | Sidereal planetary longitudes and speeds, nodes, ascendant and MC, sunrise and sunset, ayanamsa | `astronomy-engine` | `(jd, lat, lon, ayanamsa, nodeType)` → positions | `engine.test.ts` (checked against Swiss Ephemeris) |
| **Chart composition** | `lib/astro/chart.ts`, `varga.ts`, `types.ts` | Assemble the `BirthChart`: dignities, houses, D1–D60, Panchang, upagrahas | ephemeris, dasha, ashtakavarga, yogas | `POST /api/kundli/generate` `{...BirthInput, options}` → `BirthChart` | `engine.test.ts` (India 1947 chart) |
| **Dasha engine** | `lib/astro/dasha.ts` | Vimshottari (5 levels, 2 stored), Yogini, Chara (K.N. Rao); dasha-year option; active-period lookup | constants | `(moonLon, birth, depth?, yearDays?)` → `DashaPeriod[]` | `dasha.test.ts`, `engine.test.ts` |
| **Strength and yogas** | `lib/astro/ashtakavarga.ts`, `yogas.ts` | BAV and SAV, Prastaraka, Shodhana and Pindas, Kakshya; yoga detection with rule, source and evidence (Phaladeepika), Manglik | constants | planet signs → tables and flags | `engine.test.ts`, `phase5.test.ts`, `yogas.test.ts` |
| **Matching** | `lib/astro/matching.ts`, `compatibility.ts`, `match-checks.ts`, `app/api/match` | Ashtakoota (36 points), South Indian checks (Mahendra, Stree Deergha, Rajju, Vedha), Bhakoot notes, Manglik compatibility, sourced marriage reading, 24-check table | chart composition | `POST /api/match` → `MatchResponse` | `engine.test.ts`, `compatibility.test.ts` |
| **Traditional utilities** | `lib/astro/traditional.ts`, `ephemeris.ts` (`panchangSpan`) | Arudha padas, Tarabala, Chandrabala; Panchang limb start and end times | constants (ephemeris for limb times) | signs and nakshatras → padas, day quality | `phase7.test.ts` |
| **Predictive** | `lib/astro/predictive.ts`, `app/api/predictive` | Transits with Ashtakavarga bindus, kakshya, vedha and exact next sign change; Sade Sati status and periods; Varshaphala (solar return, Muntha, Mudda dasha) | ephemeris (`findSignIngresses`), ashtakavarga, chart composition | `POST /api/predictive {kind}` → `TransitReport` / `Varshaphala` | via API |
| **Predictions** | `lib/astro/prediction/` (`facts`, `catalogue`, `evaluate`, `engine`), `app/api/predictive` (`kind: "predictions"`), `app/advanced/life-prediction` | Declarative rules (marriage, career; Phaladeepika) with evidence; Vimshottari × transit timing windows; transparent scores | chart composition, ephemeris (`findSignIngresses`), yogas (`beneficMap`, `fullAspect`) | `BirthChart`, range → `PredictionReport` | `phase8.test.ts` |
| **Panchang and Muhurta** | `lib/astro/day.ts`, `lib/astro/muhurta.ts`, `app/api/panchang`, `components/panchang` | A day from sunrise to sunrise at a place, calculated on the server. Grading runs in the browser, so a person's birth star isn't sent anywhere. Open to guests | n/a | n/a | n/a |
| **Service clients** | `lib/services/*`, facade `lib/api.ts` | Browser → service HTTP; per-service base URL; `ApiError` | `fetch` | `chartService`, `placesService`, `matchingService`, `predictiveService` | typecheck |
| **Client state** | `lib/store.ts`, `lib/match-store.ts` | Current chart, saved charts (localStorage, quota-safe), last match (sessionStorage) | zustand | hooks: `useCurrentChart`, `useStoreHydrated` | n/a |
| **Chart visualization** | `components/charts/*` (North/South SVG, `ChartSwitcher`), `components/astro/tables.tsx` | Render a chart or varga, plus tables for planets, houses, dashas and Ashtakavarga | `BirthChart` type only | props: `{ ascendantSign, planets }`, `{ chart }` | n/a |
| **Feature views** | `components/astro/views.tsx`, `chart-guard.tsx`, `key-facts.tsx` | Page bodies for charts, dashas and calculations; empty and loading states | client state, services | `() => JSX` (read chart from store) | n/a |
| **Forms** | `components/forms/*`, `components/astro/place-search.tsx` | Birth-data entry, matching form, place autocomplete | services, schema | submit → `BirthChart` stored | n/a |
| **Reports** | `app/paper-view` | Printable summary | client state | n/a | n/a |
| **Content: store, education, research** | `app/store/*`, `app/education/*`, `app/research/*` plus `components/*` | Static catalog and content pages (data currently inline in pages). Perfume lives on an external store: `/store/perfume*` redirects to https://anandrasa.com (`next.config.js`). | none | static | n/a |
| **Shared UI utilities** | `lib/image-fallback.ts`, `lib/motion-features.ts`, `components/ui/bits/LazyOrb.tsx` | Safe image fallbacks (no request loops), lazily loaded animation features, deferred WebGL | framer-motion, ogl | `fallbackTo(...urls)`, `<LazyOrb {...orbProps}/>` | e2e |
| **AI assistant (UI only)** | `components/Chatbot/*`, `app/ai/*` | Chat surfaces (responses mocked) | none | n/a | n/a |
| **Book AI Chat** | `lib/books/*`, `lib/server/books/*`, `app/api/books/*`, `app/api/admin/books/*`, `components/education/Book/*` | Answers from uploaded books with book and page citations. See [book-chat.md](book-chat.md) | Supabase (Postgres, pgvector, Storage), a model provider | `POST /api/books/chat`, `pnpm books` | vitest |
| **Server config and Supabase clients** | `lib/server/env.ts`, `supabase.ts`, `admin.ts`, `supabase/` | Validated server-only Supabase configuration; user-scoped client (httpOnly session cookies, RLS applies); privileged admin client (ESLint-fenced to `lib/server`, `app/admin`, `app/api/admin`, `scripts`) | `@supabase/ssr`, `@supabase/supabase-js`, `server-only` | `getSupabaseEnv()`, `createSupabaseServerClient()`, `createSupabaseAdminClient()` | `lib/server/__tests__` |
| **Authentication** | planned: [backend-plan.md](backend-plan.md) | Guest user only until Phase 2 | n/a | n/a | n/a |

## Chart visuals

`components/viz/*` draws charts and `lib/viz/*` holds what they share: `planets.ts` (colours, house names) and `read.ts` (limits and readings, pure and tested). Both only read values from a `BirthChart`; neither calculates positions. Interaction is one `ChartSelection` (a planet or a sign) passed as `ChartInteraction` to the North, South and round charts, so a graph and a kundli can share it. Without `interaction` the kundlis stay static, as in the chat, onboarding and paper view. Saved charts from older engine versions can lack `strength`, `bhavaChalit` or `arudhas`; components return nothing or a note in that case. Design reasons: [lagna360-comparison.md](lagna360-comparison.md).

## Future microservices

When moving to separate services, extract in this order. Each step only sets one `NEXT_PUBLIC_*_SERVICE_URL` (see `lib/services/http.ts`); the UI does not change.

1. **Chart service** (birth-data, ephemeris, chart composition, dasha, strength and yogas). Stateless and CPU-bound, so it scales horizontally and caches well. Cache key: the normalized `{input, options}`; output is deterministic. It can stay in TypeScript, reusing `lib/astro` as a package.
2. **Places service**: owns the city dataset (memory-heavy). It could move to a database with a trigram or full-text index.
3. **Matching service** and **predictive service**: either call the chart service or embed the same package. Transits depend on the current date, so cache them per day.
4. **User/profile service** (new): authentication plus server-side saved charts, replacing localStorage. Store only `{input, options}` per chart and regenerate charts on demand.
5. **Catalog/commerce service** (new): move inline store product data out of pages into an API or CMS. The cart and checkout need it.
6. **AI service** (new): chat, remedies and PDFs, calling a model provider with the chart JSON as context.

Each service keeps the existing zod schemas (`lib/astro/schema.ts`) as its request contract. Publish them as a shared package so the client and services validate against the same definitions.

## Folder structure

```
app/                 routes (pages + /api route handlers)
components/
  astro/             chart-data views, tables, forms helpers
  charts/            SVG chart diagrams + chart page chrome
  common/            shared primitives (MovingGradient, SearchBar)
  layout/            header, footer, sidebar
  store/ education/ research/ Chatbot/ users/ …   feature UI
  ui/                shadcn primitives (only those in use)
lib/
  astro/             calculation engine (server-side; pure helpers usable on client)
  services/          per-domain API clients (microservice seam)
  api.ts             facade over services (backwards compatible)
  places.ts          city search (server-only)
  store.ts           client state
docs/                audit + architecture
```

## Navigation and search

- `lib/nav/modules.ts` is the one list of astrology modules: label, category, icon, search aliases and a `soon` flag for pages whose feature isn't built. The sidebar, the compact rail and the search all read it. Store, research, education and account links live in the site header, the account menu and the footer.
- `lib/nav/search.ts` searches that list in the browser (spelling variants, typos, aliases). It makes no requests and takes a few milliseconds at most, so it isn't debounced.
- `lib/nav/nav-store.ts` keeps the collapsed state, open sections, recent searches and visit counts in this browser (`kalyan-nav`). Nothing is sent to the server.
- `components/layout/sidebar.tsx`: full sidebar from 1440px, compact rail from 768px, drawer below that. A visitor's own choice wins from 1024px up.

## Vedic Astrology Library

A searchable glossary at `/education/library`, with infotips (`Term`) usable anywhere in the app, and an admin editor. See [knowledge-library.md](knowledge-library.md) and the [GeoVision research notes](geovision-research.md).

## Languages

The interface is available in English, Hindi, Bengali, Marathi, Telugu and Tamil: see [i18n.md](i18n.md). `lib/astro` stays English-only; its sentences are translated where they are shown.
