# Kalyan: Backend, Authentication and Accounts Plan

Status: **approved 2026-12-11.** Phase 0 is implemented (§6); each later phase starts only after approval.

**Decisions (2026-12-11):**
- Supabase approved as the backend.
- E-commerce is out of scope for now: no cart, checkout or payments; the store pages stay as they are. Vercel Hobby (non-commercial) is acceptable while that holds.
- The first super admin is set through an environment variable at bootstrap (Phase 5). The address is not stored in the repository.

Date: 2026-12-11.

---

## 1. Audit: what exists today

### Stack
- **App:** Next.js 14.2 (App Router), React 18, TypeScript, Tailwind, zustand, zod, vitest, pnpm, Node 22.
- **Deployment configs:** `vercel.json` (region `bom1` Mumbai; API functions get 15 s and 1 GB) and `amplify.yml` (AWS Amplify). Two hosting configs exist; neither has a database or auth.
- **There is no database and no authentication**, and there are no environment secrets beyond an unused `RECAPTCHA_SECRET_KEY` hook.

### What works well (keep, don't replace)
| Area | Where | Notes |
|---|---|---|
| Calculation engine | `lib/astro/*` (engine 1.8.0) | Pure, deterministic, server-only, 350 tests. Stateless, so it needs no database. |
| API routes | `app/api/{kundli/generate, match, places, predictive}` | Thin route handlers using zod (`parseJson`, 32 KB body cap, `handleRouteError`). This is the pattern to extend. |
| Service-client seam | `lib/services/*`, `lib/api.ts` | Per-domain HTTP clients with an `ApiError` type. Account APIs fit the same seam. |
| Import boundary | `.eslintrc.json` `no-restricted-imports` | Already keeps server-only modules out of the browser. Reuse it for secrets and admin code. |
| Security headers | `next.config.js` | HSTS, frame-ancestors none, nosniff, COOP/CORP, and a CSP (see §5 for gaps). |
| HTTPS redirect | `middleware.ts` | Will be merged with session refresh. |
| Guest usage | `lib/store.ts` | Generating a Kundli needs an account (decided 2026-12-13). Kundlis already in the browser, and matchmaking, work without one. |

### What is mocked or missing
| Item | Today | Problem |
|---|---|---|
| User identity | `currentUser = { id: "guest", name: "Guest" }` in localStorage (`lib/store.ts`) | Anyone can edit it; it isn't an identity. |
| Login and logout | Sidebar "Logout" → `router.push("/login")`, but `/login` doesn't exist (404). Header "Log out" does nothing. | Broken links. |
| Profile, Cart, Saved Papers, Tests | Read static mock data from `lib/dashboard-data.ts` | No real data. |
| Settings | `components/settings/SettingsClient.tsx` (name, email, language, timezone, notification toggles) | Local state only; nothing is saved. |
| Saved Kundlis | localStorage, up to `MAX_SAVED` (`lib/store.ts`) | Device-only and lost when storage is cleared. Moving this server-side is listed as a *future* feature (§6). |
| reCAPTCHA | `lib/recaptcha.ts` | Present but never called. |
| Rate limiting | none | The calculation endpoints are CPU-heavy and unauthenticated, so they are a cheap target for abuse. |
| Admin | none | n/a |
| AI chat history | in-memory stores | **Known issue: out of scope, left untouched.** |

### Smaller findings
- **CSP** allows `'unsafe-inline'` scripts in production, which weakens XSS protection once session cookies exist. The fix is in Phase 6.
- **`X-XSS-Protection`** is a deprecated header. It's harmless and can stay.
- **`/search` is a 404.** The sidebar search box goes there, but the page doesn't exist.
- **Hosting terms:** Vercel's free Hobby plan is for **non-commercial use only**. The store (gems, posters, accessories) makes the site commercial. See §2.6.

---

## 2. Recommended stack, with reasons

### 2.1 Database and auth: Supabase (managed Postgres plus Supabase Auth), Mumbai region
**Why this over the alternatives:**

| Option | Verdict |
|---|---|
| **Supabase** (Postgres + GoTrue Auth) | **Chosen.** It covers every required auth feature without our own crypto: email/password, Google, Facebook, email verification, password reset, refresh-token rotation with reuse detection, identity linking, TOTP MFA, captcha on auth endpoints, and admin user management. It is real Postgres with **Row-Level Security**, which is the only option here giving true database-level authorization. The free tier fits launch scale. It is open source and self-hostable, so there is no hard lock-in. It has a Mumbai region, next to Vercel `bom1`. |
| Auth.js (NextAuth) + Neon/Postgres | Free and flexible, but email verification, reset, rotation, linking, MFA and admin tooling are mostly ours to build and secure. More code means more risk. No RLS unless we build it ourselves. |
| Better Auth + Postgres | A good library, but the same "we own the security" problem. Younger ecosystem. |
| Firebase Auth + Firestore | No SQL or RLS, so the relational data planned (subscriptions, payments, reports) fits poorly. |
| Clerk / Auth0 | Excellent but paid beyond small tiers. The brief asks for free and open source. |

**Free-tier caveats** (verify the current limits when creating the project):
- A free project **pauses after about 7 days without activity.** Real traffic, or a scheduled health ping, prevents this.
- No point-in-time recovery. Phase 6 adds our own nightly `pg_dump`.
- The built-in email sender is heavily rate-limited and meant for testing only. Production needs **custom SMTP** (below).

### 2.2 Server access pattern: server-only Supabase, httpOnly cookies
- **Approach:** all Supabase calls run on the server (Server Components, Server Actions, Route Handlers) through `@supabase/ssr`. The session lives in **httpOnly, Secure, SameSite=Lax cookies**. There is **no browser Supabase client.**
- **Benefits:**
  - Tokens are never readable by page JavaScript, so XSS can't steal a session.
  - The anon key never needs to reach the browser.
  - The CSP stays tight.
  - The existing "browser → own `/api`" architecture stays the same.
- **Middleware** refreshes the session on each request, so login persists across navigations and refreshes. Server code always checks the user with `auth.getUser()`/`getClaims()` (validated), **never `getSession()`** (unvalidated cookie contents).
- **User-scoped queries** use the user's own JWT, so **RLS applies to every query**. This is a second line of defense behind the server checks.
- **The service-role key** (which bypasses RLS) is used only in one small `server-only` module for admin operations and account deletion. ESLint blocks importing it anywhere else.

### 2.3 Data access and migrations
- **Queries:** `@supabase/supabase-js` with generated TypeScript types (`supabase gen types`). **No ORM.** A direct-connection ORM would connect as a privileged role and bypass RLS. It would also add a dependency without a real benefit at this size.
- **Migrations:** plain SQL files in `supabase/migrations/`, version-controlled and applied with the Supabase CLI. Each change gets a forward migration. Rollbacks are written as new forward migrations.
- **Validation:** keep **zod** at every boundary (it is already used everywhere). Server Actions and route handlers validate input; the database enforces constraints again.

### 2.4 Email: custom SMTP on a free tier
- **Purpose:** verification, reset and change-email messages go through **Resend** (free tier, about 3,000 emails a month) or **Brevo** (free, about 300 a day).
- **Requirement:** either needs a domain you control, with SPF and DKIM records. **I need to know which domain to use.**
- **Templates:** Supabase sends the messages using our own branded templates.

### 2.5 Abuse protection
- **Auth endpoints:** Supabase's built-in auth rate limits, plus **Cloudflare Turnstile** (free and privacy-friendly) on signup, login after failures, and password reset. Supabase supports Turnstile natively.
- **App API routes (calculations, account APIs):** **Upstash Redis** with `@upstash/ratelimit`. It is free and serverless-friendly; the rate-limit state has to be shared across serverless instances, so in-memory limits don't work. If you'd rather not add a service, a Postgres-function limiter is a fallback, at the cost of extra database load.

### 2.6 Hosting
- **App:** keep **Vercel** (it is already configured, Mumbai region).
  - **Decision for you:** Hobby (free) is non-commercial only. Choose one:
    - Vercel Pro (about $20 a month) once the store sells.
    - Netlify's free tier.
    - Cloudflare Workers via OpenNext (free, but more setup).
  - The architecture works the same on all three, because nothing here depends on Vercel-only features.
  - I recommend removing `amplify.yml` later, so there is one deployment path.
- **Database and auth:** Supabase Cloud, `ap-south-1` (Mumbai).

### 2.7 New dependencies (minimal)
- `@supabase/supabase-js` and `@supabase/ssr`.
- `server-only`.
- Supabase CLI (development only).
- Phase 6: `@upstash/ratelimit` and `@upstash/redis`.
- **Nothing else.** No ORM, no auth library, and no UI kit change.

---

## 3. Architecture

```
Browser (React, no tokens in JS)
   │ fetch /api/*  ·  Server Actions  ·  page navigations (cookies: httpOnly session)
   ▼
Next.js on Vercel (single app, no microservices)
   middleware.ts ─ HTTPS redirect · session refresh · route guards (/account, /admin)
   app/(auth)/…        login, signup, verify, reset, OAuth callback   (Server Actions)
   app/account/…       profile, settings, connected accounts, sessions, export, delete
   app/admin/…         dashboard (admins only, MFA required)
   app/api/*           existing calculation APIs (unchanged contract) + rate limits
   lib/server/supabase.ts   user-scoped client (RLS applies)           server-only
   lib/server/admin.ts      service-role client (bypasses RLS)          server-only, ESLint-fenced
   lib/auth/*              session helpers, requireUser(), requireRole(), permissions
   lib/astro/*             calculation engine (unchanged, stateless)
   ▼
Supabase (Mumbai)
   Auth (GoTrue): users, identities, sessions, refresh tokens, MFA
   Postgres: public.* tables with RLS · SECURITY DEFINER helpers · pg_cron jobs
```

**Layers of authorization.** All three checks happen on every protected action:
1. **Middleware:** a fast redirect away from pages the user can't open. This is for user experience only, never trusted.
2. **Server Action or route handler:** `requireUser()` or `requirePermission('users.manage')`. This is the real gate.
3. **Postgres RLS:** enforces ownership and roles even if a server bug slips through.

**Generating a Kundli needs an account (changed 2026-12-13).** `POST /api/kundli/generate` answers 401 to guests, and the form opens a sign-in popup that keeps the birth details and continues afterwards. Matchmaking, transits, annual charts and predictions stay open to guests.

---

## 4. Database design

All tables live in `public`, with RLS **enabled and forced**. `auth.users` is owned by Supabase. We reference it and never modify it directly, except through the Auth admin API.

### 4.1 Tables for this program

```sql
-- Roles & permissions (RBAC). Small, seeded, admin-managed.
create type app_role as enum ('user', 'admin', 'super_admin');   -- future: 'astrologer', 'support'
create type account_status as enum ('active', 'suspended', 'pending_deletion');

create table role_permissions (
  role        app_role not null,
  permission  text     not null,            -- e.g. 'users.read', 'users.suspend', 'roles.grant', 'audit.read', 'stats.read'
  primary key (role, permission)
);

create table user_roles (
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        app_role not null,
  granted_by  uuid references auth.users(id) on delete set null,
  granted_at  timestamptz not null default now(),
  primary key (user_id, role)
);

create table profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  display_name       text check (char_length(display_name) between 1 and 80),
  avatar_url         text check (avatar_url ~ '^https://'),
  locale             text not null default 'en' check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  timezone           text not null default 'Asia/Kolkata',
  preferences        jsonb not null default '{}'::jsonb,  -- chart style, ayanamsa, notification toggles (zod-validated server-side)
  status             account_status not null default 'active',
  terms_version      text,                                 -- accepted Terms/Privacy version
  terms_accepted_at  timestamptz,
  deletion_requested_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index profiles_status_idx on profiles (status) where status <> 'active';
create index profiles_created_idx on profiles (created_at desc);

-- Append-only audit trail (security + admin actions).
create table audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references auth.users(id) on delete set null,
  action       text not null,              -- 'auth.login', 'auth.password_reset', 'admin.user.suspend', 'account.delete_requested', …
  target_type  text,
  target_id    text,
  metadata     jsonb not null default '{}'::jsonb,   -- never passwords/tokens/birth data
  ip_hash      text,                       -- salted hash, not raw IP (privacy)
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_actor_idx   on audit_logs (actor_id, created_at desc);
create index audit_logs_target_idx  on audit_logs (target_type, target_id);

-- Daily usage rollup for the admin dashboard (cheap: one upsert per metric per day).
create table usage_daily (
  day     date not null,
  metric  text not null,                   -- 'chart.generate', 'match', 'predictive', 'signup', 'login'
  count   bigint not null default 0,
  primary key (day, metric)
);
```

**Why `user_roles` is a separate table, not a column on `profiles`:**
- Users must be able to edit parts of their profile but **never** their role.
- A separate table with **no** insert, update or delete policy for ordinary users makes that structural rather than a column-level detail someone could miss.
- It also allows several roles at once in the future, such as user plus astrologer.

### 4.2 Helper functions
- `is_admin()` and `has_permission(p text)`: `SECURITY DEFINER`, `STABLE`, with `search_path` pinned. They read `user_roles` joined to `role_permissions` for `auth.uid()`. RLS policies call these.
- `handle_new_user()`: a trigger on `auth.users` insert. It creates the `profiles` row (taking the display name and avatar from OAuth metadata) and grants the `user` role. It runs as definer, so the client never inserts roles.
- `record_audit(action, target_type, target_id, metadata)`: definer. The only path for writing to `audit_logs`; the actor is always `auth.uid()` and can't be supplied by the client.
- `bump_usage(metric)`: definer. An atomic upsert into `usage_daily`.

### 4.3 RLS policies (summary)

| Table | User (own data) | Admin | Notes |
|---|---|---|---|
| `profiles` | select/update **own** row (`id = auth.uid()`) | select all; update `status` via admin action only | Column grants: `authenticated` may update only `display_name, avatar_url, locale, timezone, preferences, terms_*`. **Never `status`, `id` or `created_at`.** |
| `user_roles` | select own | select all; insert/delete only with `roles.grant` (super_admin) | Nobody can grant themselves a role: the policy rejects `user_id = auth.uid()` on insert. |
| `role_permissions` | select | select | Changed only by migrations. |
| `audit_logs` | select own `auth.*` events (security history) | select with `audit.read` | **No update or delete policy for anyone.** Insert only via `record_audit()`. |
| `usage_daily` | none | select with `stats.read` | Written only via `bump_usage()`. |

Policies are written `to authenticated` with `(select auth.uid())`. The subselect is cached per query, which is the documented RLS performance pattern. Every column used in a policy is indexed.

### 4.4 Data retention
| Data | Retention | Mechanism |
|---|---|---|
| Account pending deletion | 30-day grace period, then hard-deleted | `pg_cron` daily job → Auth admin delete. Cascades remove profile and roles; audit `actor_id` becomes null. |
| Audit logs | 12 months | `pg_cron` monthly purge |
| `usage_daily` | indefinite (aggregate, no personal data) | n/a |
| Auth sessions and refresh tokens | managed by Supabase. Settings: access token 1 h, refresh rotation on, reuse detection on, session inactivity timeout 30 days. | Supabase Auth settings |

### 4.5 Ready for future features (designed now, built later)
These slot in as **new tables plus RLS**, with no rework:
- **Saved Kundlis:** `kundlis(id, owner_id → auth.users, name, birth_date, birth_time, timezone, place_name, lat, lon, gender, options jsonb, engine_version, tags text[], is_primary, created_at, updated_at, deleted_at)`.
  - Stores **only the inputs**; charts are regenerated by the engine. The stateless design already supports this.
  - Policy: owner-only.
  - On first login, offer to import the localStorage charts.
- **Reports and Life Predictor results:** `reports(id, owner_id, kundli_id, kind, params jsonb, engine_version, storage_path, created_at)`. Generated files go in Supabase Storage with owner-only bucket policies.
- **Numerology and compatibility:** compatibility gets `matches(owner_id, kundli_a, kundli_b, …)`. Numerology is stateless calculation, the same as the astro engine.
- **Subscriptions and payments:**
  - Tables: `plans`, `subscriptions(user_id, plan_id, status, period_end, provider, provider_ref)` and `payments` (write-only from a verified **webhook**).
  - Provider: Razorpay suits India.
  - Features check an **entitlement** function (`has_entitlement('reports.pdf')`), never a plan name, so plans can change without touching feature code.
- **Astrologer accounts:** add the `astrologer` role, `astrologer_profiles`, and `consultations`. RBAC already supports multiple roles per user.
- **AI chat history:** a later `conversations` and `messages` table, owner-only. **Not touched now.** Book AI Chat is separate and has its own tables: [book-chat.md](book-chat.md).

---

## 5. Authentication flows and security

### 5.1 User-facing flows
| Flow | Design |
|---|---|
| **Sign up (email)** | Fields: name, email, password (zxcvbn-style minimum enforced by Supabase: 8+ characters, plus Supabase's leaked-password check where available). Turnstile. Terms checkbox. → "Check your inbox". The verification link goes to `/auth/confirm?token_hash&type=signup`, which verifies with `verifyOtp` (PKCE-safe on the server), signs the user in and redirects to `next`. |
| **Sign in (email)** | Email and password. **Generic error** ("Email or password is incorrect"), so attackers can't tell which accounts exist. Turnstile appears after repeated failures. Unverified emails get a "Resend verification" option. |
| **Google / Facebook** | One button each, at the top of both forms. Server action → `signInWithOAuth` (PKCE) → provider → `/auth/callback` → `exchangeCodeForSession` → redirect. **Sign-up and sign-in are the same click.** |
| **Account linking** | *Automatic:* the same **verified** email across providers links to one account (Supabase's default behavior). *Manual:* Settings → Connected accounts → "Connect Google/Facebook" (`linkIdentity`) or "Disconnect", which is blocked if it would leave no way to sign in. |
| **Facebook specifics** | Some Facebook accounts have **no email** (registered by phone). Those users are asked to add and verify an email before continuing. Meta requires a privacy-policy URL and a **data-deletion callback URL**; I'll add `/api/auth/facebook/data-deletion`. |
| **Forgot password** | Enter email → always "If an account exists, we've sent a link" (no enumeration). Turnstile. Link goes to `/auth/confirm?type=recovery`, then `/account/update-password`. Other sessions are revoked after a change. |
| **Change email or password** | Changing email requires confirming **both** the old and new addresses (Supabase "secure email change"). Changing password requires a recent login. |
| **Persistent login** | httpOnly cookies, with middleware refreshing the access token on every request. Survives refreshes, navigation and browser restarts until the 30-day inactivity timeout or logout. |
| **Logout** | "Log out" signs out this device (`scope: 'local'`); "Log out of all devices" is in Settings (`scope: 'global'`). Cookies are cleared and the refresh token is revoked on the server. The UI then reverts to Guest; local tools keep working. |
| **Account recovery** | Password reset by email. A user who only used social login can still set a password later via reset. A user who loses access to their email contacts support, and an admin verifies them through an audited manual process. |
| **Redirect safety** | `next` parameters accept **same-origin relative paths only**, which prevents open redirects. |

### 5.2 Administrators
- **Same login page.** Admin status is a role, not a separate account type, so there's no second auth system to secure.
- **TOTP MFA (free in Supabase) is required.** `/admin` requires a session at assurance level 2 (`aal2`); an admin without MFA is sent to enroll first.
- **The first super admin** is created by a one-off SQL script run by you, not through the UI. Promotions after that are made in the admin UI by a super admin and recorded in the audit log.

### 5.3 Roles and permissions
| Permission | user | admin | super_admin |
|---|:-:|:-:|:-:|
| Use all tools (guest or signed in) | ✓ | ✓ | ✓ |
| Read and edit own profile, settings and connected accounts | ✓ | ✓ | ✓ |
| View own security history; export own data; delete own account | ✓ | ✓ | ✓ |
| `stats.read`: platform statistics and usage | | ✓ | ✓ |
| `users.read`: list and search users (email, status, created, last sign-in, providers) | | ✓ | ✓ |
| `users.suspend`: suspend or reactivate; force sign-out | | ✓ | ✓ |
| `audit.read`: view audit logs | | ✓ | ✓ |
| `roles.grant`: grant or revoke admin | | | ✓ |
| Delete another user's account | | | ✓ (audited) |

Admins **cannot** see users' private astrological data. That doesn't exist server-side yet, and when saved Kundlis arrive they stay owner-only by RLS. Support access would need an explicit, audited permission.

### 5.4 Admin dashboard (Phase 5)
- **Overview:** total users, new sign-ups (7 and 30 days), active users, provider split, verified versus unverified, calculation API volume per day (from `usage_daily`).
- **Users:** paginated, searchable table. Each user's detail page shows profile, identities, status, roles and recent security events. Actions: suspend/reactivate (Auth `ban_duration` plus status), sign out all sessions, resend verification. Every action needs confirmation and is audited.
- **Audit log:** filterable by actor, action, target and date.

### 5.5 Threat model and mitigations
| Threat | Mitigation |
|---|---|
| **Credential stuffing / brute force** | Supabase auth rate limits; Turnstile; generic errors; login-alert emails (optional setting). |
| **Session theft via XSS** | httpOnly cookies (no tokens in JavaScript); React output escaping; `react-markdown` without raw HTML; **Phase 6: CSP with nonces and `'strict-dynamic'`**, removing `'unsafe-inline'` from `script-src`. |
| **CSRF** | SameSite=Lax cookies. Server Actions get Next's built-in Origin check. Mutating route handlers check `Origin`/`Host` and require `application/json`. No state-changing GET requests. |
| **IDOR** | No endpoint accepts a `user_id` for one's own data; the server derives it from the session. RLS `owner = auth.uid()` on every table. UUIDs, not sequential IDs. Cross-user tests in the suite. |
| **Privilege escalation** | Roles in a separate table with no user write policies. Column-level grants on `profiles`. Policies forbid granting oneself a role. The service-role key is server-only and ESLint-fenced. Tests try every escalation path. |
| **Token replay / refresh-token theft** | Refresh rotation with reuse detection (reuse revokes the whole session family); short-lived access tokens; global sign-out after a password change. |
| **Account enumeration** | Identical responses for "exists" and "doesn't exist" on signup, reset and resend. |
| **Open redirect** | `next` must be a relative same-origin path. |
| **Account takeover via linking** | Automatic linking only on **verified** emails; manual linking requires an active session; unlinking can't remove the last sign-in method. |
| **Secrets leakage** | Only `NEXT_PUBLIC_SITE_URL` is public. `SUPABASE_URL`, the anon key, the service-role key, SMTP and Upstash credentials are server-only. Startup env validation with zod. `.env*` is already gitignored. Secrets live in host environment variables. |
| **Abuse of calculation APIs** | Upstash rate limits per IP (stricter for anonymous users, looser when signed in); the existing 32 KB body cap and zod validation. |
| **Data privacy (India DPDP Act 2023)** | Birth date, time and place are personal data. Collect only what's needed; host in Mumbai; self-serve **export** (JSON) and **deletion**; consent recorded (`terms_version`); salted IP hashes in logs; no personal data in application logs; privacy policy updated to cover accounts, cookies, processors (Supabase, the email provider) and retention. |
| **Account deletion** | User confirms by password or recent login → `pending_deletion` → immediate global sign-out → 30-day grace period (they can cancel by signing in) → hard delete by `pg_cron`. Admin deletion is immediate but audited. |
| **Backups / data loss** | Nightly `pg_dump` via a GitHub Action, encrypted, kept 14 days. A restore drill is part of Phase 6. |

### 5.6 Performance and caching
- **Calculation APIs:** unchanged and stateless. A client-side cache already exists; server-side response caching of deterministic charts can come later.
- **Personalized responses:** `Cache-Control: private, no-store`. Never cached by the CDN.
- **Middleware cost:** session refresh is one cookie check and occasionally one token refresh. No database query in middleware.
- **Queries:** every query is indexed (see §4.1). Admin lists use keyset pagination on `created_at`. RLS helper functions are `STABLE` and use the `(select auth.uid())` pattern.
- **Connections:** supabase-js uses HTTP (PostgREST), so there are no Postgres connection pools to exhaust from serverless functions.

---

## 6. Phased roadmap

Each phase ends with tests passing, a production build, a manual browser check, and **your approval before the next phase starts.**

### Phase 0: Foundations (no user-visible change): ✅ implemented 2026-12-11

**Delivered:** `supabase/` scaffold (CLI 3.6, `config.jsonc` with secure auth defaults), `lib/server/env.ts` (validation that rejects swapped keys and `NEXT_PUBLIC_` exposure), `lib/server/supabase.ts` (user-scoped, httpOnly cookies), `lib/server/admin.ts` (service role, no session), ESLint fence, `vitest.config.ts` (`server-only` stub, `@` alias), `.env.example`. Verified: 367 tests; lint and types clean; a client import of the admin client fails the build; no secrets in browser bundles; pages and APIs unchanged. **Hosted project (2026-12-11):** `fatfaovaygushzqczhir` in ap-south-1 (Mumbai). Auth is configured to match `supabase/config.jsonc`:
- Site URL `http://localhost:3000`, plus redirect URLs for localhost and 127.0.0.1.
- Email confirmation required.
- Manual identity linking enabled.
- Passwords: 8+ characters with letters and digits; changing one needs a recent login and the current password.
- Secure email change (on by default).

`.env.local` holds the URL and publishable key; the secret key is added by the owner. Checked: env validation passes, the auth settings endpoint returns 200 (signups on, autoconfirm off) and PostgREST is reachable. The leaked-password check needs the Pro plan and is off. A separate Singapore project (`milhsponsyedjzxhooms`) created earlier is unused; pause or delete it.

- **Tasks:**
  - Create the Supabase project (Mumbai), which needs your account.
  - Add a `supabase/` folder (config, `migrations/`, `seed.sql`).
  - Add env schema validation (`lib/server/env.ts`).
  - Add `server-only` guards.
  - Add `lib/server/supabase.ts` (user-scoped) and `lib/server/admin.ts` (service role).
  - Add an ESLint fence around `admin.ts`.
  - Add `.env.example`.
- **Dependencies:** `@supabase/supabase-js`, `@supabase/ssr`, `server-only`; Supabase CLI (development).
- **Tests:** env validation unit tests; an ESLint rule test showing a client file importing `admin.ts` fails lint.
- **Acceptance:** the app builds and runs exactly as today with Supabase environment variables set or unset; no secrets reach the client bundle (bundle grep check).

### Phase 1: Schema, RLS and roles: ✅ implemented 2026-12-11

**Delivered:**
- **Migration** `supabase/migrations/20261211120000_phase1_accounts_rbac.sql`:
  - Tables: `profiles`, `user_roles`, `role_permissions` (seeded), `audit_logs`, `usage_daily`.
  - RLS on every table, column-level grants on `profiles`, and no access at all for `anon`.
  - Helper functions in a `private` schema that the Data API does not expose.
  - Permission-checked RPCs `admin_grant_role`, `admin_revoke_role` and `admin_set_account_status`, plus `bump_usage` (service role only).
  - Triggers: the signup trigger, `updated_at`, and audit logging of role and status changes.
- **Rules beyond the original task list:**
  - Nobody can change their own roles or status.
  - Only a super admin can change an admin's status.
  - A suspended admin loses all permissions immediately.
  - The base `user` role cannot be removed.
- **Applied to the hosted project** through the dashboard SQL editor, in one transaction, and recorded in `supabase_migrations.schema_migrations`, so `supabase db push` treats it as applied.
- **Types:** `lib/server/database.types.ts`, written by hand in the CLI's format; both clients are typed with it. Regenerate it with the CLI once that is logged in.

**Tests:**
- 44 offline checks against PGlite with a Supabase-like `auth` stub (scratch script, not committed).
- `pnpm test:db` (`lib/server/__tests__/rls.db.test.ts`) against the hosted project: 9 tests pass. They create four throwaway users and delete them; the database was confirmed empty afterwards.
- `pnpm test` is unchanged and offline (367 tests).

**Security Advisor:** 0 errors. The 3 warnings ("signed-in users can execute SECURITY DEFINER function") are for the three `admin_*` RPCs and are accepted by design: each checks the caller's permission and refuses everyone else, as the tests confirm.

**Original plan:**
- **Tasks:** write the §4.1 tables and §4.2 functions as migration `0001`; add RLS policies, column grants, the new-user trigger, a `role_permissions` seed, and generated types.
- **Database changes:** a new `public` schema only; `auth` is untouched.
- **Tests:** SQL policy tests (Supabase `test db`/pgTAP, or vitest against a disposable project), covering:
  - User A can't read or update B's profile.
  - A user can't change their own `status` or insert into `user_roles`.
  - An admin can read users, but not grant roles unless they're a super admin.
  - Audit logs can't be updated or deleted.
  - The trigger creates a profile and the `user` role.
- **Acceptance:** all policy tests pass; Supabase's database linter reports no "RLS disabled" or "security definer search_path" warnings.

### Phase 2: Email/password auth and sessions: ✅ implemented 2026-12-11 (SMTP and Turnstile waiting on you)
- **Tasks:**
  - Merge session refresh into `middleware.ts`, keeping the HTTPS redirect.
  - New pages: `/login`, `/signup`, `/forgot-password`, `/auth/confirm`, `/account/update-password`.
  - Server actions for each.
  - Configure custom SMTP and branded templates.
  - Add Turnstile.
  - Header and sidebar: real user, working **Log in / Log out** (fixes the current 404 and dead button), Guest state preserved.
  - Remove the fake `currentUser` from `lib/store.ts`; identity comes from the server. The store's saved-chart logic is untouched.
- **Files:** `middleware.ts`, `app/(auth)/**`, `lib/auth/**`, `components/layout/{header,sidebar}.tsx`, `lib/store.ts` (only the user fields).
- **Tests:**
  - Unit tests for the safe-redirect helper and zod schemas.
  - Integration tests: signup → verify → login → refresh persists → logout clears cookies and revokes the refresh token; reset flow; enumeration-safe responses.
  - Browser checks of every page, with no regression to guest tools.
- **Acceptance:** login survives refresh and navigation; logout works on all devices; tools unchanged for guests.
- **What was built:**
  - Auth goes through a server-only auth client (`lib/server/auth-client.ts`). It uses the secret key plus `sb-forwarded-for`, so Supabase rate-limits each visitor's IP rather than our server's. It exposes only `.auth`, so it can never query tables. Data queries keep using the publishable key under RLS.
  - Sessions live in httpOnly, SameSite=Lax cookies (Secure in production). No Supabase code or keys run in the browser. `getClaims()` verifies the ES256 JWT locally.
  - Server actions in `lib/auth/actions.ts`, validated with zod. Signup, resend and reset always give the same reply, so they don't reveal which emails exist. Sign-in refuses suspended or banned accounts. A password change signs out other devices.
  - `safeNextPath` blocks open redirects, including encoded `//`, backslashes and CR/LF.
  - `/auth/confirm` accepts both `token_hash` and PKCE `code` links.
  - `/api/auth/session` (no-store) feeds `AuthProvider`, so every tool page stays static.
  - Middleware refreshes sessions, guards `/account/*`, and sends signed-in users away from the auth pages.
  - Migration `20261211140000_signup_terms_consent.sql` records the terms version and acceptance time at signup.
  - The Turnstile widget and CSP are ready; they activate when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set and the secret is added in Supabase.
- **Supabase project hardening (dashboard, 2026-12-11):**
  - Email confirmation required; secure password and email change on; current password required for updates; minimum 8 characters with letters and digits.
  - IP address forwarding on; legacy anon and service_role JWT keys disabled; asymmetric (ES256) signing keys.
  - Refresh-token reuse detection on; access token lifetime 1 hour.
  - Data API exposes only `public`; new tables are not exposed automatically; `graphql_public` removed.
  - Security Advisor: 0 errors (3 accepted warnings for the `admin_*` SECURITY DEFINER RPCs). Performance Advisor: 0 warnings.
  - Pro-only and left off: leaked-password check, session time-box and inactivity timeout.
- **Verified:**
  - `pnpm test:db`: 17 live tests (8 auth-flow plus 9 RLS). They cover signup link → session cookies, one-time links, identical errors for a wrong password and an unknown email, unconfirmed accounts refused, refresh-token rotation and revocation on logout, reset → other sessions ended, Supabase-side password policy, and the account status lookup.
  - Unit tests: 416. Production build: middleware bundles for Edge; no secret appears in client bundles.
  - Browser: login with `next`, header and sidebar states, logout from both, signup validation, guest redirect from `/account`.
- **Still needs you:**
  - Custom SMTP (Resend or Brevo plus your domain). The built-in sender delivers only to members of your Supabase organisation, 2 emails per hour, so real users cannot sign up until this is done. After SMTP, switch the templates to `token_hash` links and turn on security notification emails.
  - Cloudflare Turnstile keys (both free).
  - The Supabase environment variables in Vercel (Production). Sign-in on the live site stays off until they are set.
- **Production hardening (2026-12-12):**
  - Upgraded to Next.js 15.5, React 19 and zod 4. Next.js 14 has no fix for the critical image-optimiser vulnerabilities. `pnpm audit --prod` went from 44 findings to 0; patched sub-dependencies are pinned in `pnpm.overrides`.
  - Fonts ship from `@fontsource` packages (`lib/fonts.ts`) because `next/font/google` failed builds at random when Google answered with a different URL format.
  - API body limit (32 KB) is enforced while reading, so it also holds without a Content-Length header.
  - Supabase Site URL is `https://kalyan-dashboard.vercel.app`, which is also an allowed redirect; localhost stays allowed for development.
  - Live at `https://kalyan-dashboard.vercel.app`; a push to `Production` deploys.

### Phase 3: Google and Facebook sign-in, account linking
- **Tasks:**
  - Set up the OAuth apps. **You** create the Google Cloud and Meta apps; I'll give exact settings and redirect URLs.
  - Add `/auth/callback`.
  - Social buttons.
  - Settings → Connected accounts (link and unlink).
  - Handle Facebook accounts without an email.
  - Add the Meta data-deletion callback.
- **Tests:**
  - Callback rejects bad or replayed codes.
  - Unlinking the last identity is blocked.
  - Linking requires a session.
  - Manual end-to-end check with real Google and Facebook test users.
- **Acceptance:** sign-up and sign-in with each provider; the same verified email ends up as one account.

### Phase 4: User account features
- **Tasks:**
  - Wire `/profile` and `/settings` to real data (name, avatar, language, timezone, preferences, notification toggles). Only those two mock sources are replaced; Cart, Saved Papers and Tests stay as they are until their features exist.
  - Security tab: recent sign-ins and "Log out of all devices".
  - Data export (JSON).
  - Account deletion with a 30-day grace period (`pg_cron` job).
  - Terms consent capture.
  - Update the privacy policy text.
- **Tests:**
  - Profile update ignores forbidden fields.
  - Export contains only the user's own data.
  - Deletion: immediate sign-out, cancel on re-login within the grace period, hard delete after it (job tested with a shortened interval).
- **Acceptance:** everything editable persists; deletion is fully verifiable.
- **Status (13 Dec 2026):** built, with a first-run welcome flow (`/welcome`) and account-saved charts on top of the original scope.
  - Migration `20261212100000_profile_details_and_birth_charts.sql` adds `profile_details`, `birth_charts` and the private `avatars` bucket. All are owner-only: there is deliberately no admin read policy. Applied to the hosted project on 13 Dec 2026. The secret key (`service_role`) also has no access to these tables, so server code must read them as the signed-in user.
  - Birth data can be written only while consent is on record (checked by RLS). Withdrawing consent deletes every stored chart.
  - Only birth details, chart options and a short summary are stored. The engine recalculates the full chart when it is opened.
  - Uploaded photos are decoded and re-encoded by the server (512 px WebP, no metadata) and streamed only to their owner.
  - Charts opened from an account are removed from the browser at sign-out.
  - Changed from the plan: account deletion is immediate, after re-entering the password, with no 30-day grace period.
  - Not built: recent sign-ins list, changing the sign-in email, sending notification emails.

### Phase 5: Admin dashboard
- **Tasks:**
  - `/admin` (MFA enforced), with overview stats, users list/detail, suspend/reactivate, force sign-out, role management (super admin only) and the audit log viewer.
  - `bump_usage` calls in the API routes.
  - Bootstrap script for the first super admin.
- **Tests:**
  - A non-admin gets 404 on every admin route and action, at each of the three layers.
  - An admin without MFA is redirected to enrollment.
  - Every admin action writes an audit row.
  - Suspension blocks login and kills sessions.
- **Acceptance:** an admin can manage users end-to-end; every action is traceable.

### Phase 6: Hardening and operations
- **Tasks:**
  - Upstash rate limits on calculation and account APIs.
  - Nonce-based CSP (remove `'unsafe-inline'` scripts).
  - Security header review.
  - Health ping to prevent free-tier pausing.
  - Nightly encrypted `pg_dump` plus a restore drill.
  - Error monitoring (optional: Sentry's free tier).
  - Written threat model and incident runbook.
  - OWASP ASVS L1 checklist pass.
- **Tests:**
  - Rate-limit tests (429 with `Retry-After`).
  - CSP check: no inline-script violations across all routes.
  - Load smoke test of the calculation APIs.
- **Acceptance:** checklist complete; backups restorable; no CSP violations.

**Later, after this program, each with its own plan:** saved Kundlis server-side (with localStorage import), reports, Life Predictor history, numerology, compatibility history, subscriptions and payments (Razorpay), astrologer accounts, AI chat history.

---

## 7. Decisions needed from you
1. **Approve Supabase** (managed Postgres plus Auth, Mumbai) as the backend.
2. **Hosting:** stay on Vercel (Pro once commercial) or move to a free commercial-friendly host (Netlify or Cloudflare)? And can `amplify.yml` be retired?
3. **Email domain** for sending verification and reset email (needed for SPF and DKIM), and the provider: Resend or Brevo.
4. **Accounts you'll create:** Supabase, Google Cloud OAuth client, Meta developer app, Cloudflare Turnstile, and Upstash (Phase 6). I'll give step-by-step settings for each. I won't create accounts or handle your passwords.
5. **Who is the first super admin** (which email address)?
