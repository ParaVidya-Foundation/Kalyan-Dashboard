# KALYAN Blogs: architecture

The blog is part of the existing site: same accounts, same professional profiles, same notification bell, same database, same
look. It adds a public magazine (`/blogs`), a writing studio (`/blogs/write`) and an editors' desk (`/admin/blogs`).

AI Blogs (`/research/aiblogs`) use this editor with their own database, picture store and rights: see `docs/ai-blogs.md`.

## What was there before

- `/research/blogs` and `/research/aiblogs`: sample pages with fixed texts, no database. They are untouched but no longer linked.
- Reusable and reused: Supabase sign-in, `user_roles`/`role_permissions` with two-step sign-in for staff, `researchers` (professional
  profiles), `connect_notifications` (the bell), the server helpers of the research library (`lib/server/research/{db,http}.ts`),
  its interface kit (`components/research/library`), `sharp`, zod, the glossary with its links to the library, the test database
  in memory (`test/support/local-supabase.ts`).
- Missing: an editor, article tables, picture storage for articles, moderation, article pages and their search data.

## The main decision: two copies

| Table | Who sees it | When it changes |
| --- | --- | --- |
| `blogs` | the author; administrators once it was sent in | with every save |
| `blog_publications` | everyone | only when the article goes live (again) |

So an unapproved change can't reach readers: public functions never look into `blogs` for text. Editing a live article
marks it "changed since it was published"; readers keep the approved text until the change is published in turn.

## Routes

| Route | Rendering | For |
| --- | --- | --- |
| `/blogs` | on request, database answers cached | the list: featured articles first, search, filters by topic, tag and author |
| `/blogs/[slug]` | static on first visit, 5 minutes, cleared at every change | article; an old address leads to the new one |
| `/blogs/edit` | on request, never cached | the writer's articles and numbers |
| `/blogs/write`, `/blogs/edit/[id]` | frame only; the editor loads in the browser | writing; first-time profile. `/blogs/new` leads to `/blogs/write` |
| `/admin/blogs`, `/[id]`, `/[id]/edit`, `/reports`, `/authors`, `/terms`, `/settings`, `/log` | on request | `blog.manage` and two-step sign-in |
| `POST /api/blogs/save` | | autosave (a route, so the browser can finish it while the page closes) |
| `POST /api/blogs/[id]/pictures` | | upload |
| `GET /api/blogs/pictures/[id]/[size]` | public pictures cached, private ones not | pictures |
| `POST /api/blogs/[id]/read`, `POST /api/blogs/report` | | counted reads, reports |

`blogs` is reserved as a username, so no profile can take the address. The words `write`, `new` and `edit` can't be article addresses.
Everything else that changes something is a server action (`lib/blogs/actions.ts`) with a fixed list of names and a zod schema for each.

## Code

- `lib/blogs`: what browser and server share. `doc.ts` the only definition of an allowed document, `types.ts` the zod schemas,
  `autosave.ts` the saver, `recovery.ts` the copy on the device, `paste.ts` Word and Google Docs, `structured.ts` data for search engines.
- `lib/server/blog`: `read.ts` cached reading, `files.ts` pictures, `terms.ts` links to the library.
- `components/blogs`: public parts; `studio/` the editor; `desk/` the editors' tools.
- `supabase/migrations/20261223100000_blog_tables.sql`, `20261223100100_blog_functions.sql`,
  `20261227100000_blog_search_one_pass.sql`.

## Writing and saving

- The text is stored as Tiptap JSON, never as HTML. `cleanDoc` rebuilds every document from known nodes, marks and attributes in the
  browser and again on the server; the database refuses unknown node types once more. Pages are drawn from JSON by React
  (`article-body.tsx`), so no stored text is ever used as HTML.
- Autosave: 1.5 seconds after the last key, at most 10 seconds while typing goes on, one request at a time. A repeated request
  carries the same key and is answered from the first one, so a lost answer creates no second article.
- Every save names the version it is based on. An older one gets `BL001` / HTTP 412 and the writer chooses; the other text stays
  as a revision either way.
- Revisions: one per manual save, submission, publication and administrator's edit, and at most one automatic one per ten minutes of
  writing. Not one per keystroke.
- A copy on the device (`localStorage`, per account and article, 30 days) covers lost connections and closed windows. It is
  offered, never applied by itself, and removed when the server has the text.

## Workflow

`draft → submitted → review → published | scheduled | approved | revision | rejected`, then `unpublished`, `archived`, or the
bin (`deleted_at`; erased for good only from there). `blog_settings`: is writing open, does everything need review, after how many approved
articles an author publishes directly (3). `blog_authors.publishing`: `default`, `direct`, `review` or `blocked` for one person.
Dates need no timer: public functions compare `published_at` with now, and the next visit turns the status and rings the bell.

Administrators can't read or publish a draft that was never sent in. When they edit an article, the author's text stays as a
revision, the author is told, and the log keeps it.

## Database

15 tables. All ids are UUIDs except the log's; foreign keys delete with their article, except the log, which outlasts it.

| Table | Holds |
| --- | --- |
| `blogs` | working copy, status, version, settings for search engines, sources |
| `blog_publications` | the public copy with its search index |
| `blog_revisions` | earlier texts with kind, editor and note |
| `blog_categories`, `blog_tags`, `blog_tag_relations` | topics |
| `blog_slugs` | every address an article had |
| `blog_assets`, `blog_file_trash` | pictures; files waiting to be deleted |
| `blog_reviews` | decisions and what the author was told |
| `blog_reports` | reports by readers |
| `blog_reads` | one row per reader, article and day, as a keyed hash |
| `blog_authors`, `blog_settings` | rights and policy |
| `blog_admin_actions` | append-only log, guarded by a trigger |

Each function is one transaction, so an article is never half published. Rows are locked while they change.

Comments, likes, follows of topics and newsletters were not asked for and are not there.

## Packages

| Added | Why |
| --- | --- |
| `@tiptap/{core,pm,react,starter-kit,extensions,extension-table,extension-text-align}` 3.35 (MIT) | the editor. Only free extensions |
| `@playwright/test`, `@axe-core/playwright` (development) | browser and accessibility tests with the installed Chrome |

Nothing was removed or upgraded. Considered and left out:

| Not added | Because |
| --- | --- |
| react-query | one screen saves in the background, and needs version rules it doesn't have |
| react-hook-form, resolvers | the forms are short; the same zod schemas check them on both sides |
| sanitize-html, DOMPurify | no HTML is stored or shown; pasted HTML goes through the browser's parser and the editor's schema |
| file-type | `sharp` reads the file for real, which says more than its first bytes |
| Tiptap's image extension | pictures are our own ids, not addresses, so a foreign picture can't get in |
| React Testing Library, user-event | Playwright tests the same behaviour in a real browser |
| a search engine, Redis, queues, a paid editor | Postgres does it; no new bills |

## Security

| Risk | Answer |
| --- | --- |
| Access | no role has a grant on any blog table, and row-level security is on without a policy. Only `security definer` functions with a fixed `search_path` reach them, and each asks who is signed in |
| Other people's articles | "not there" and "not yours" are the same answer |
| Roles | `blog.manage` is asked in the database for every action, with the second step of sign-in; hiding a button is never the protection |
| Script injection | JSON rebuilt from a list of allowed parts; links only `http(s)`, `mailto`, or inside the site; structured data has `<` escaped |
| SQL injection | parameters everywhere; the one composed query (`blog_list`) is put together from fixed parts only |
| Forged requests | same-origin check on every route; server actions have Next.js's own |
| Uploads | 4 MB, read by `sharp`, JPEG/PNG/WebP only, at most 50 megapixels, drawn again as WebP: hidden data and anything attached to the file is gone. Random names, private bucket. SVG and GIF are refused |
| Private pictures | a picture is public only while a public article uses it. A copy a browser or the CDN already has can live for up to an hour after an article is taken down |
| Floods | limits per address and account on uploads, reads and reports (existing limiter), and limits in the database: 30 new articles a day and 1,200 saves an hour per person |
| Readers' privacy | reads are counted with a hash that changes daily; no address is stored |
| Page addresses | the site's rule for caching style files and pictures for a year also matched pages ending in "css", "js" or "ico" (`/blogs/learning-css`); it now asks for the dot (`next.config.js`) |
| Caches | only answers that are the same for everyone are cached; pages for signed-in people are never |
| Secrets | the server's key is used in `lib/server` only, for pictures and counting |

## Search engines and links

Own title and description per article, canonical address, Open Graph with a JPEG picture, `BlogPosting` and breadcrumb data, sitemap,
one `h1`, a table of contents from the headings. Filtered lists and searches are `noindex`. Terms in an article link to the
library (first mention only), and papers with the same tags are listed below it.

## Backup and recovery

Before applying the migrations to the live database, and before every later change to these tables:

1. Supabase dashboard → Database → Backups: check that a recent backup exists (free projects have none; then step 2 is the backup).
2. `pg_dump "$DATABASE_URL" --schema=public --schema=private --format=custom --file=kalyan-before-blogs.dump`, kept outside the repository.
3. Pictures aren't part of a database backup: copy the `blogs` bucket (`supabase storage cp -r ss:///blogs ./blogs-backup --experimental`).

To bring back single articles: `pg_restore --data-only --table=blogs --table=blog_revisions …` into an empty database and copy the rows over.
A lost publication can be made again from the revision of kind `published`. An article in the bin or an earlier text needs no backup:
the author and administrators restore those themselves.

To take the blog out: put back the previous version of the site, then run `docs/blog-rollback.sql`. The migrations only add things, so the old site
works with them in place; taking the code back alone is enough in an emergency.

## Tests

`npx vitest run lib/blogs lib/server/blog` (rules in the database, routes, uploads, autosave, documents, rollback) and `pnpm test:e2e`
(four people in a real browser, against a production build with a database in memory). `npx tsx scripts/bench-blogs.ts` measures.
Neither touches the hosted database.

## Measurements

On 22 December 2026, on the development computer (8 GB). The database is Postgres in memory (PGlite), so the hosted one will differ;
the comparison is what counts.

Database functions, 5,000 made-up articles of 720 words, middle of 9 runs, in ms:

| | first version of the list | now | now, without indexes |
| --- | --- | --- | --- |
| latest 12 | 37.2 | 10.5 | 18.9 |
| page 100 | 37.2 | 14.9 | 19.3 |
| one category | 6.7 | 5.8 | 10.9 |
| most read | 46.1 | 25.2 | 25.4 |
| search, rare word | 22.8 | 24.3 | 25.4 |
| search, common word | 78.8 | 52.7 | 54.3 |
| one article | | 4.4 | 5.3 |
| open the editor | | 1.6 | 2.6 |
| autosave, 1,350 words | | 1.6 | 1.0 |

The list was one statement for every case, which Postgres could only plan for the worst one. It is now put together from fixed parts, so
each kind uses its own index; searches count while they look, lists count apart.

Typing in an article of 10,000 words: 6 ms per key in the middle, 24 ms at worst. `/blogs` with an empty database: 0.70 s for the
first request after a start, then 0.02 to 0.03 s.

Scripts (production build, first load): shared by all pages 103 kB before, 104 kB now. `/blogs` 196 kB, an article 202 kB, `/research/posts/[slug]`
188 kB before and 189 kB now. The editor is about 171 kB more (compressed) and loads on the writing pages only.
