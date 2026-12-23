# Integrations: accounts, ids and settings

One place for everything connected to the site. Public ids may stand here. Secrets never do: they live in Supabase or Vercel only.

## State (2026-12-23)

| Service | Belongs to | Id | State |
| --- | --- | --- | --- |
| Supabase | project Kalyan-Dashboard | `fatfaovaygushzqczhir` | working |
| Vercel | project `kalyan-dashboard`, branch `Production` | – | working |
| Google sign-in | Kalyan Tech Google account, Cloud project KALYAN | `kalyan-518606` (number `751842390219`) | consent screen made; the owner creates the client and pastes its id and secret into Supabase |
| Google Analytics 4 | Kalyan Tech Google account, account `421861467`, property `571434243` | `G-6YCEWMFDS9` (stream `16610533147`) | live and receiving |
| Google Tag Manager | Kalyan Tech Google account, container KALYAN Website | `GTM-KPLS2DW6` | live; empty, for later tags |
| Search Console | Kalyan Tech Google account | `https://kalyan-dashboard.vercel.app/` | verified by HTML tag; sitemap read, 299 pages |
| Merchant Center | – | – | not possible yet, see below |
| Meta business | Kalyan Tech | `2204999963472184` | exists |
| Meta Pixel (dataset "KALYAN Website") | Kalyan Tech | not yet | paused by the owner |
| Conversions API | same Pixel | – | code ready |
| Facebook sign-in | Kalyan Tech | not yet | paused by the owner |

The Analytics, Tag Manager, Search Console and Merchant accounts of Anand Rasa belong to the shop. Don't use them here.

## Addresses

| What | Value |
| --- | --- |
| Site | `https://kalyan-dashboard.vercel.app` |
| Callback for Google and Facebook | `https://fatfaovaygushzqczhir.supabase.co/auth/v1/callback` |
| Allowed return addresses in Supabase | site`/**`, `http://localhost:3000/**`, `http://127.0.0.1:3000/**` |
| Sitemap | site`/sitemap.xml` |
| Privacy, terms, data deletion | site`/privacy`, site`/terms`, site`/privacy` |

Sign-in is explained step by step in `docs/oauth-setup.md`.

## Settings in Vercel (Production)

| Name | Secret | From |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | no | the site's address |
| `NEXT_PUBLIC_GA_ID` | no | Analytics > Data streams, `G-…` |
| `NEXT_PUBLIC_GTM_ID` | no | Tag Manager, `GTM-…` |
| `NEXT_PUBLIC_META_PIXEL_ID` | no | Events Manager, the dataset's id |
| `META_CAPI_TOKEN` | **yes**, mark as Sensitive | Events Manager > dataset > Settings > Conversions API |
| `GOOGLE_SITE_VERIFICATION` | no | Search Console, the `content` of the HTML tag |
| `META_DOMAIN_VERIFICATION` | no | Meta business settings > Domains, the `content` of the meta tag |

A change takes effect with the next deployment. Set them for Production only, so that previews aren't counted.

## How visits are measured

- Nothing from Google or Meta is loaded before the visitor allows it. The choice is kept for 180 days in the cookie `kalyan-consent` and can be changed with "Cookie choices" in the footer. Taking it back removes their cookies and reloads the page.
- Without an id a service isn't loaded, isn't allowed by the Content Security Policy and isn't mentioned in the banner.
- Private pages (dashboard, settings, admin, password reset and others, see `lib/tracking.ts`) aren't measured. Search words and usernames are taken out of reported addresses. Names, email addresses, birth details and results are never sent.
- The Pixel reads the real address by itself, so it only runs on pages whose address holds nothing but campaign words.

| Event | Sent to | When |
| --- | --- | --- |
| `page_view` | Analytics | public pages |
| `sign_up` (`method`) | Analytics | an account was made and confirmed; sent on the next public page |
| `generate_kundli`, `match_kundli` | Analytics | a result was shown; no details |
| `PageView` | Meta Pixel | public pages |
| `CompleteRegistration` | Meta Pixel and Conversions API | an account was made; both carry the same id, so Meta counts it once |

In Analytics, switch off "Page changes based on browser history events" and "Site search" under Enhanced measurement: the site reports its own pages, with cleaned addresses. In Tag Manager, don't add another Analytics tag or Pixel, or visits are counted twice. The container is for later tags only.

Google also keeps a container of its own for the Analytics stream (`GTM-N5XJKPTC`, Analytics > stream > Configure tag settings). Its tag ignores what the site says about automatic page views, so the same is set there: `send_page_view`, `allow_google_signals` and `allow_ad_personalization_signals` are `false`, and user-provided data (reading emails, phone numbers and addresses off the page) is off. Without this every page counts twice. Don't put that container on the site.

`META_TEST_EVENT_CODE` shows server events under "Test events"; remove it afterwards.

## Merchant Center

KALYAN isn't eligible yet. Its store shows products, but the checkout button does nothing, so nothing can be bought; there are no stock, delivery or return rules either. Google requires all of that and suspends accounts that send such products. The perfumes are sold on anandrasa.com, which has its own Merchant Center account. A feed makes sense once KALYAN sells something itself.

## Moving to the permanent domain

1. Vercel > Domains: add it and make it the main one. HTTPS comes by itself.
2. Vercel: change `NEXT_PUBLIC_SITE_URL` and deploy. Sitemap, canonical addresses, emails and events follow.
3. Supabase > URL Configuration: change the Site URL, add `https://new-domain/**`.
4. Google Cloud: add the domain to Branding and to the client's JavaScript origins. The callback stays the same.
5. Meta app: App domains, privacy and terms addresses. The callback stays the same. Verify the new domain.
6. Search Console: add the new domain (DNS check), send the sitemap, use "Change of address".
7. Analytics: change the stream's address.
