# Google and Facebook sign-in

The code is complete. Each button appears by itself, within a minute, once its provider is switched on in Supabase, and disappears when it is switched off. No key belongs in this repository, in Vercel or in the browser: both secrets live in Supabase only.

## What to enter where

| What | Value |
| --- | --- |
| Callback address for both providers | `https://fatfaovaygushzqczhir.supabase.co/auth/v1/callback` |
| Site address | `https://kalyan-dashboard.vercel.app` |
| Privacy policy | `https://kalyan-dashboard.vercel.app/privacy` |
| Terms | `https://kalyan-dashboard.vercel.app/terms` |

Supabase already allows the return addresses (Authentication > URL Configuration): `https://kalyan-dashboard.vercel.app/**`, `http://localhost:3000/**` and `http://127.0.0.1:3000/**`. With a domain of your own, add it there, change the Site URL, and change `NEXT_PUBLIC_SITE_URL` in Vercel.

### Google

1. Open <https://console.cloud.google.com/auth/overview>, create or choose a project and fill in Branding: app name KALYAN, a support email, and the addresses above.
2. Audience: choose External, then Publish app. While it is in testing, only the test users you list can sign in.
3. Data Access: `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. Nothing else.
4. Clients > Create client > Web application. Authorized JavaScript origins: the site address and `http://localhost:3000`. Authorized redirect URI: the callback address.
5. Copy the client ID and client secret to Supabase > Authentication > Sign In / Providers > Google, switch it on and save.

Until Google has checked the brand, its page may name `fatfaovaygushzqczhir.supabase.co` instead of KALYAN.

### Facebook

1. Open <https://developers.facebook.com/apps>, create an app and choose the use case for signing people in with Facebook Login.
2. Use cases > Authentication and account creation > Edit: make sure `email` is there beside `public_profile`. Without it nobody can sign in.
3. Facebook Login > Settings > Valid OAuth Redirect URIs: the callback address.
4. App settings > Basic: privacy policy, terms, an icon and a category. For data deletion use the privacy policy address; it explains how to delete an account.
5. Copy the App ID and App secret to Supabase > Authentication > Sign In / Providers > Facebook, switch it on and save. Leave "Allow users without an email" off.
6. Publish the app (Live mode). Before that only people with a role in the app can sign in. Meta may ask for a review or a verified business first.

## How it works

- `/auth/oauth/<provider>` starts, `/auth/callback` finishes. PKCE: the verifier is in an httpOnly cookie, so only the browser that began a sign-in can finish it.
- The sign-in and sign-up pages leave for the provider and come back to where the person was heading. The sign-in window on other pages opens the provider in a window of its own, so that nothing typed is lost; if it is blocked, the page leaves instead.
- One email address is one account. Supabase links a provider to the account with the same address and removes what an unconfirmed account had before, so nobody can wait in an account made with somebody else's address.
- The database trigger `handle_new_user` makes the profile. `completeProfile` (`lib/server/oauth.ts`) then fills in an empty name, keeps the provider's picture current and records the terms. A name somebody chose is never replaced.
- Suspended accounts are refused, as with a password.
- An account without a password is deleted after a provider sign-in in the same session within the last ten minutes, instead of the password.

## Tests

`npx vitest run lib/server/__tests__/oauth.test.ts` runs the real routes and the real migrations. The provider and Supabase's sign-in service are imitated (`test/support/local-supabase.ts`), so linking there follows Supabase's documentation. After switching a provider on, try these once on the live site: a new account, an address that already has a password, cancelling, and signing out.

## Connecting from the settings

Settings > Connected accounts can join a Google or Facebook account to the one that is open, also when its email address is a different one, and take it away again. For that, switch on **Allow manual linking** in Supabase under Authentication > Sign In / Providers. Until then people see "Connecting accounts isn't switched on for this site yet."; signing in with the same address still joins both by itself.
