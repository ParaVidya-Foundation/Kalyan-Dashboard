# Kalyan Dashboard: Performance Audit

Audit date: 2026-12-07. Next.js 14.2.35 App Router, React 18, Tailwind v4, Zustand.

## How this was measured

- **Production build:** `pnpm build`, served by `next start`. Dev mode compiles each page on first visit, so it is always slow and is not representative.
- **Lighthouse 13:** run headless in Chrome on 12 pages. Mobile preset: Moto G-class CPU at 4× slowdown, slow-4G throttling.
- **Bundle composition:** `@next/bundle-analyzer`, with sizes gzipped.
- **Assets:** sizes measured on disk under `public/`, plus a check of every `<Image>` element.

These are local measurements, so TTFB excludes network latency and Vercel cold starts. Treat scores as relative (before against after), not as field data.

## Baseline (before)

Lighthouse, mobile preset:

| Page | Score | FCP | LCP | TBT | CLS | Transfer |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | 99 | 1.07 s | 1.07 s | 119 ms | 0 | 344 KB |
| `/dashboard` | 89 | 1.08 s | 3.48 s | 150 ms | 0.019 | 373 KB |
| `/charts/d9` | 79 | 1.23 s | 3.68 s | 425 ms | 0 | 374 KB |
| `/match-making` | 96 | 1.07 s | 1.07 s | 18 ms | 0.124 | 343 KB |
| `/store` | 98 | 1.07 s | 2.25 s | 23 ms | 0 | 408 KB |
| `/store/perfume` | 89 | 1.39 s | 2.00 s | 77 ms | 0.036 | **46.8 MB** |
| `/store/accessories` | n/a (Lighthouse `NO_NAVSTART`) | | | | | 1.45 MB |
| `/store/poster` | 66 | 1.22 s | **8.66 s** | 354 ms | 0 | 5.8 MB |
| `/education` | 93 | 1.07 s | 3.14 s | 65 ms | 0 | 456 KB |
| `/education/test` | 90 | 1.07 s | 3.50 s | 131 ms | 0 | 394 KB |
| `/ai/dasha` | 85 | 1.22 s | 3.40 s | 300 ms | 0 | 539 KB |
| `/research/aiblogs` | 100 | 1.07 s | 1.07 s | 19 ms | 0 | 555 KB |

The JavaScript is moderate (88–188 KB first-load per route). Most of the slowness comes from three things: server rendering on every request, very heavy images, and images that are preloaded when they shouldn't be.

## Findings

| # | Issue | Root cause | Impact | Fix | Priority |
| --- | --- | --- | --- | --- | --- |
| 1 | Every page (~80) is server-rendered on each request | `export const dynamic = "force-dynamic"` in `app/layout.tsx`, repeated in 14 pages | No static HTML and no CDN caching. On Vercel every view runs a function, so TTFB includes cold starts and render time and costs function invocations. | Remove it, so pages without request-time data become static (○) | **Critical** |
| 2 | `/store/perfume` downloads 46.8 MB | A 45 MB, 1920×800 animated GIF (`check.gif`) with `priority` and `unoptimized` | Every visitor downloads 45 MB, and it competes with the LCP image. Unusable on mobile data. | Convert to animated WebP, lazy-load, drop `priority` | **Critical** |
| 3 | Below-the-fold banners preloaded at full width | `priority` plus `width={2000}` with no `sizes` on store banners (accessories ×3, poster, gems, perfume) | The browser preloads 2048 px and 3840 px variants of every banner, phones included, before visible content. LCP is 8.7 s on poster. | Add `sizes`; keep `priority` only on the first above-the-fold image | **Critical** |
| 4 | `priority` on images rendered inside lists | Card, carousel and grid components (perfume cards, gem cards, product carousel, bento, posters) set `priority` on every item | Dozens of images are preloaded at once, which saturates bandwidth and delays LCP | Remove `priority` from repeated items (lazy by default) | **High** |
| 5 | Very large source images | PNGs of 1–3.3 MB (banners, books, profile image); 128 WebPs of 365–1006 KB | Slow first optimization on Vercel, more image-optimizer work and cost, and large downloads for anything not optimized | Re-encode oversized sources (WebP, capped dimensions) | **High** |
| 6 | Fonts preloaded on every page that most pages never use | Geist Mono is imported in the root layout and never applied. Playfair (4 weights) and Poppins (5 weights) are `preload: true` globally but used by only 3 components (blog hero, perfume section). Body text uses the system stack; Geist Sans is applied only by the header and footer, which import it themselves. | Preload hints for fonts that are never painted compete with critical resources on every page | Drop the unused Geist Mono import and the duplicate Geist Sans import; set Playfair/Poppins to `preload: false` | **High** |
| 7 | Full framer-motion in the shared bundle | Header and footer import `motion`; 76 files use it | 43.6 KB gzipped on every page; parse and execute time adds to TBT and INP on mobile | `LazyMotion` with `m` components and async feature loading | **Medium** |
| 8 | Dead code and unused dependencies | 32 unused shadcn UI wrappers, 13 unused feature files and hooks; packages imported only by them (`recharts`, `embla-carousel-react`, `cmdk`, `vaul`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `sonner`, `react-hook-form`, `@hookform/resolvers`, many `@radix-ui/*`), and some imported by nothing (`three`, `immer`, `motion`) | No runtime cost, since unused modules are not bundled. Slower installs and builds and a bigger maintenance surface. | Delete unused files; remove orphaned packages | **Medium** |
| 9 | Middleware runs on every page request | `middleware.ts` matches all pages but is a no-op on Vercel | One extra edge invocation per request, a few ms each | Keep it (it is needed when self-hosting); documented | **Low** |
| 10 | `/store/accessories` fails Lighthouse (`NO_NAVSTART`) | The page works in a browser. Likely three preloaded multi-MB banners stalling the trace. | Makes the page unmeasurable | Should clear after fixes 3–5; re-test | **Low** |
| 11 | "Slow" when run with `pnpm dev` | Dev mode compiles each route on first visit (8 s for `/`) | Perceived slowness locally only | Use `pnpm build && pnpm start` to judge speed | Info |

### Already in good shape

- Images use `next/image` throughout; no raw `<img>`.
- The heavy calculation engine (`lib/astro`) runs only on the server, inside API routes. Pages receive JSON and do not ship the ephemeris to the browser.
- Static assets get immutable cache headers, and CSP and security headers are set.
- `react-markdown` is already loaded with `next/dynamic`.

## Plan

1. Static rendering (finding 1).
2. Assets: GIF, `sizes` and `priority`, re-encoding sources, fonts (findings 2–6).
3. JavaScript: `LazyMotion` (finding 7), dead code and dependencies (finding 8).
4. Module boundaries for the future microservice split (see `docs/architecture.md`).
5. Verify: build, routes, calculation tests, console errors, then re-run Lighthouse.

### Found during implementation

| # | Issue | Root cause | Impact | Fix | Priority |
| --- | --- | --- | --- | --- | --- |
| 12 | Infinite request loop on product and card pages with a missing image | `onError` handlers set `img.src` to a fallback but left `srcset` in place, so the browser re-requested the broken URL, which failed again and fired `onError` again | 367 requests in 8 s on one product page; CPU and bandwidth burn until the tab closes | `lib/image-fallback.ts` `fallbackTo()`: drops `srcset`/`sizes`, walks a fallback list once (22 handlers) | **Critical** |
| 13 | WebGL orb compiles shaders during page load | `ogl` orb mounted on render in the AI chat and test hero | ~700 ms long task on `/ai/dasha` and `/education/test` | `components/ui/bits/LazyOrb.tsx`: own chunk, mounts when visible and the main thread is idle | **High** |
| 14 | Poster image trail downloads 2550 px originals | `ImageTrail` used raw `/Poster/Posters/pos*.webp` URLs (up to 1 MB each) for 240 px sprites | ~3.5 MB extra on `/store/poster` | Trail uses `/_next/image?...&w=640&q=75` copies | **High** |
| 15 | Broken links | Footer `/education/books` (route is `/education/Books`), footer and sidebar `/store/bracelet` (no such route) | 404s from primary navigation | Fixed to existing routes | **Medium** |
| 16 | Horizontal overflow on mobile | Sidebar was `sticky` (in flow) on mobile and hidden only after hydration; main columns lacked `min-w-0` | Pages scrolled sideways on phones | Sidebar `fixed` below `md`, `flex-1 min-w-0` on layout mains | **Medium** |
| 17 | `/ai/dasha` showcase image never displayed | The image optimizer rejects the 3.2 MB `showcase.svg` (400) | Broken image | `unoptimized` on that `<Image>` (SVGs gain nothing from the optimizer) | **Low** |

Finding 2 was resolved by removing the perfume section entirely at the owner's request: `/store/perfume` and `/store/perfume/*` now 308-redirect to https://anandrasa.com, navigation links point there, and the GIF, video and images were deleted.

## Results (after)

### Deterministic

| Metric | Before | After |
| --- | --- | --- |
| Statically prerendered pages | 3 | 76 (only the 4 API routes are dynamic) |
| Average first-load JS per page | 140.8 kB | 116.7 kB |
| Largest first-load JS | 188 kB | 153 kB |
| `public/` size | 88 MB | 17 MB |
| `/store/poster` transfer | 5.8 MB | 2.2 MB |
| `/store/accessories` transfer | 1.45 MB | 1.14 MB |
| Requests from one broken product image | unbounded loop (367 in 8 s) | at most 2 |
| Direct dependencies removed | | 33 (none added) |

### Lighthouse, mobile preset, median of 3–5 runs

| Page | Score | LCP | TBT | Transfer |
| --- | --- | --- | --- | --- |
| `/` | 99 | 1.07 s | 114 ms | 347 KB |
| `/dashboard` | 81 | 4.42 s | 220 ms | 479 KB |
| `/charts/d9` | 86 | 3.91 s | 138 ms | 382 KB |
| `/store/accessories` | 99 (was unmeasurable) | 1.30 s | 125 ms | 1.14 MB |
| `/store/poster` | 51–54 | 7.8 s | ~900 ms | 2.2 MB |
| `/ai/dasha` | 76 | 3.31 s | 895 ms | 625 KB |
| `/education/test` | 69 | 4.17 s | 688 ms | 418 KB |

**Read these carefully.** The baseline was single runs; the machine's state changed during the session, and TBT on pages with continuous WebGL/framer animations swings by several hundred ms between identical runs. A controlled A/B on the same build and machine (5 runs each) isolates the orb change: `/education/test` TBT 908 → 688 ms, `/ai/dasha` 1598 → 895 ms with `LazyOrb`. The deterministic numbers above are the reliable ones. Verify field numbers with Vercel Speed Insights or PageSpeed Insights after deploying.

### Remaining

- `/store/poster`: LCP ~7.8 s. Several stacked WebGL backgrounds (`Iridescence`) and large poster images in the hero/carousel; needs a design decision (fewer simultaneous animations, smaller hero art).
- `/dashboard` LCP 3.5–4.4 s: chart SVG and cards render after hydration of the persisted store.
- Missing content files (404/400): `/Accessories/Accessories/accessories-1..6.webp`, `/rings/nomi-*` (images and `nomi-360.mp4`), `/Posters/*.webp`, `/Poster/Testimonials/testimonial1..4.mp4`, `/workshop-bento/*.jpg`, `/Poster/Posters/trail*.webp`, `/books/placeholder.webp`, `/images/avatar.png`, `/Research-paper/Jyotish/astrology-of-seers.pdf`, `/Poster/Bento/D9-Poster.webp`.
- 128 WebP sources of 365 KB–1 MB remain; served through the optimizer, so users get resized copies, but first-hit optimization on Vercel is slower.
