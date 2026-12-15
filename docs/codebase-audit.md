# Codebase audit, December 2026

Follows `performance-audit.md` (7 December). Versions, licences and dates were checked against npm and
official pages on 14 December 2026. Timings come from one Windows laptop, so read them as ratios.

## Do this first

**Next.js 15 gets no security releases after 31 January 2027**
([support policy](https://nextjs.org/support-policy)). Kalyan runs 15.5.29, the newest 15.x. Move to 16
in January as its own change. Nothing else in the audit is as urgent.

## What the project uses

| Area | Today | Verdict |
|---|---|---|
| Framework | Next.js 15.5, React 19.3, TypeScript 5.9 | Good; upgrade Next.js by the end of January |
| Astronomy | [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19, MIT | Keep. Last release December 2023, but the astronomy doesn't go out of date and tests compare it with Swiss Ephemeris values |
| Astrology | Own code in `lib/astro` (charts, vargas, dashas, matching, Panchang, transits) | Keep; well tested and free of licence limits |
| API | Next.js route handlers, zod validation, 32 KB body limit | Good; had no request limits (fixed) |
| Database | Supabase Postgres, row-level security on every account table | Good. Indexes match the queries and policies use the cached `(select auth.uid())` form |
| Sign-in | Supabase Auth, tokens verified locally in middleware | Good; needs your own SMTP before new visitors can confirm accounts |
| Caching | Static pages; nothing for the sky calculations | Fixed |
| Interface | Tailwind 4, Radix, framer-motion 11 (loaded lazily), lucide | Good |
| AI / book search | Separate work in progress (`book-chat.md`) | Not audited here |
| Languages | Separate work in progress (`lib/i18n`) | Not audited here |
| SEO | Sitemap, robots and structured data exist | Good base |
| Hosting | Vercel, Mumbai region | Good |

`pnpm audit --prod` found no known vulnerabilities on 14 December.

## What was changed

| Problem | Change |
|---|---|
| The server searched decades of planet positions again for every person, though sign changes depend only on the sky | `lib/astro/ephemeris.ts` finds them once per fixed calendar stretch and keeps them (bounded memory) |
| Birthplace search read every city for each keystroke | `lib/places.ts` looks up by first two letters; the slower "contains" search runs only when results are short |
| Nothing stopped one client from keeping a server busy | `lib/server/rate-limit.ts`: 90 calculations and 240 place searches a minute, then HTTP 429 |
| The validation library (25 KB) was loaded on every page for one constant | `lib/account/default-preferences.ts` |
| Each return to the tab cost a session request (three database reads) | At most once a minute; other tabs announce sign-in and sign-out at once |
| Menus, selects and toasts had opening animations that never ran | The installed `tailwindcss-animate` is now switched on |
| The security policy allowed Google Analytics, Google Fonts and any https connection, none of them used | Removed from `next.config.js`; moved calculation services are still allowed through their `NEXT_PUBLIC_*_SERVICE_URL` |

### Before and after

| Measurement | Before | After |
|---|---|---|
| Transits, calculation (repeat) | 266 ms | 4 ms |
| Predictions over 20 years, calculation (repeat) | 899 ms | 10 ms |
| Transits, first one on a new server | 173 ms | 139 ms |
| Predictions, first one on a new server | 419 ms | 286 ms |
| Transits API, 8 different people, median | 221 ms | 17 ms |
| Predictions API, 8 different people, median | 766 ms | 23 ms |
| Birthplace search, calculation | 52 ms | 0.5 ms |
| Birthplace search API | 50 ms | 29 ms |

- The validation library (25 KB compressed) no longer loads with every page. No change in loading time
  is claimed for it: the page timings taken earlier also included the sidebar split described below.
- `/panchang` still blocks for about 1.4 s on a simulated slow phone (4x CPU slowdown, 1.6 Mbit/s).
- Birth charts, matching and Panchang were not targeted and did not change measurably.

### Tried and dropped

Loading the sidebar and chat only on tool pages saved about 36 KB on the others, but the main content of
`/store` came no sooner and `/charts/d9` took 4.4 s instead of 3.8 s on a simulated slow phone (11 loads
each, median). Without a Suspense boundary it also caused a React hydration mismatch. Leave it as a plain import.

### Accuracy

The benchmark's calculated results were identical before and after, down to the same hash. The same
25 birthplace searches returned identical results. The existing Swiss Ephemeris comparisons still pass.

### Limits of the request limiter

It counts in each server's memory, so it is not one global quota, and it resets when a server stops.
For a hard limit add one rule in the Vercel Firewall for paths starting with `/api/`. The
[documentation](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) says the free plan has
one such rule per project and 1,000,000 allowed requests a month included.

## Recommendations

### Essential

| What | Why | Cost | Effort |
|---|---|---|---|
| [Next.js 16](https://nextjs.org/docs/app/guides/upgrading/version-16) | Security releases for 15 end on 31 January 2027 | Free | Medium: separate branch, full browser test |
| [Custom SMTP in Supabase](https://supabase.com/docs/guides/auth/auth-smtp) | New visitors can't confirm their accounts without it | Free tiers exist | Low, needs your accounts |
| [Vercel Firewall rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) | Request limit across all servers | Free allowance, see above | Low, in the dashboard |

### High value

| What | Why | Cost | Effort |
|---|---|---|---|
| Reduce the work `/panchang` does on load | About 1.4 s of blocking on slow phones, the largest remaining page problem | Free | Medium |
| [Sentry](https://docs.sentry.io/platforms/javascript/guides/nextjs/) or Vercel's logs with alerts | Nobody is told when the live site fails. Keep birth details out of reports | Free tier; adds JavaScript | Low to medium |
| [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) keys | The sign-up protection is already built but has no keys | Free | Low |

### Optional

| What | Why | Effort |
|---|---|---|
| [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) (MIT) | Maintained Tailwind 4 replacement for `tailwindcss-animate`, last released in 2023 | Low |
| Remove `autoprefixer` | `postcss.config.mjs` doesn't load it; [Tailwind 4 adds prefixes itself](https://tailwindcss.com/docs/upgrade-guide) | Low |
| zod [`jitless`](https://zod.dev/) setting | Stops a harmless "eval blocked" notice in the browser console | Low |
| Drop the Unsplash, Pixabay and Pexels hosts in `next.config.js` | No image in the code uses them | Low |
| Vitest, zustand, framer-motion and tailwind-merge major versions | No known problem today; take them one at a time after Next.js 16 | Low to medium each |

### Not recommended

| What | Why |
|---|---|
| [Swiss Ephemeris](https://www.astro.com/swisseph/swephprice_e.htm) (`sweph`) | AGPL or a paid licence (listed at CHF 700). The present engine already agrees with it within the tested limits |
| Redis or a hosted cache | The repeated work is now cached in memory; a network call would cost more than it saves |
| tRPC, GraphQL or another API layer | Few routes, already typed and validated |
| Prisma or Drizzle | Supabase's client already applies row-level security as the signed-in user |
| A second chart or animation library | Charts are the project's own SVG; framer-motion covers motion |
| A hosted search service | Tool and place search already run locally |
| A paid vector database | Postgres with [pgvector](https://github.com/pgvector/pgvector) is enough for the book library |

## Roadmap

1. Now: release these changes; add the firewall rule; set up SMTP.
2. By 31 January 2027: Next.js 16.
3. After that: `/panchang` load work, error alerts, Turnstile keys.
4. When convenient: the optional items.

## Not covered

- An unused-file scan is not part of this report and no files or packages were removed.
- Signed-in pages were not tested in a browser, as that needs a real account.
- Nothing was measured on the live site.
