# KALYAN Research

A repository for astrology research: authors submit papers, editors moderate them, administrators publish
them, and readers find, read and cite them. This document holds the audit made before the work
(18 December 2026), the design, the roadmap, and what is still open.

Profiles, the network, notifications, projects, checks and appeals were extended afterwards: see `docs/connect.md`.
`/research/researchers` now leads to `/people`.

## 1. Audit

### What existed

| Area | Found | Decision |
|---|---|---|
| Sign-in | Supabase Auth, httpOnly `SameSite=Lax` cookies, tokens verified on the server, open-redirect guard | Reused |
| Roles | `user`, `admin`, `super_admin`; permissions in `role_permissions`; audited grants | Extended with four roles |
| Database | Row-level security on every table, nothing granted to `anon` | Same rules for the new tables |
| Storage | Private buckets `avatars` and `books` | Same pattern, new private bucket `research` |
| Limits | `lib/server/rate-limit.ts`, per server instance, in memory | Kept; the new features count in the database, so limits hold across instances |
| Audit log | `audit_logs`, append-only | Reused |
| Editors | Book library and knowledge library, each with its own permission | Untouched |
| Research papers | Twelve sample papers written into the page, all opening one page | Replaced |
| Saved papers | Three made-up documents | Replaced by the reader's real bookmarks |
| Blogs, AI blogs | Sample articles written into the pages | Untouched |
| `/paper-view` | The printable Kundli. Not about research papers | Untouched |

### Security findings

| # | Finding | Severity | State |
|---|---|---|---|
| 1 | The sample "paper" is a PDF in `public/`, open to everyone. It is not research: it is a private person's CV | High (privacy) | No page links to it now. The file, and its copy in the public git history, need the owner's decision |
| 2 | Twelve papers with invented authors, and one shown as "Peer-Reviewed" with a journal volume | High (trust) | Removed |
| 3 | Copy protection on the paper page was only blocked keys and right-click. It also stopped readers using a keyboard or screen reader | Medium | Removed; access is decided on the server |
| 4 | Two-step sign-in is switched off in `supabase/config.jsonc`, and nothing asked administrators for it | Medium | Built here and required for research staff. Must be switched on in Supabase |
| 5 | `POST` and `DELETE` under `/api/admin/*` don't check where the request came from. `SameSite=Lax` cookies stop cross-site requests today, so this is a missing second layer | Low | Not changed (other features). Every new route checks it |
| 6 | The content policy allows inline scripts, which Next.js needs without nonces | Low | Not changed. User text is never put on a page as HTML |
| 7 | Request limits are per server instance | Low | Known from the earlier audit; the new features use the database |

No way was found for a visitor to read another person's data through the existing routes. The hosted
project itself was not tested.

### What was missing

Everything about papers except the look of the list: storage, real papers, URLs, metadata, submission,
review, moderation, roles, versions, corrections, citations, profiles, follows, notifications, reports,
policies, and an access limit enforced on the server.

## 2. Design

### Where decisions are made

Every rule lives in the database, in functions that check the signed-in user themselves. No research
table can be read or written directly by `anon` or `authenticated`. The web server passes requests on as
the user, so a mistake in a page or route cannot give anyone more than the function allows. The secret key
is used for two things only: files in private storage, and recording how a file was processed.

### Roles

| Permission | Author | Reviewer | Moderator | Editor | Admin | Super admin |
|---|---|---|---|---|---|---|
| `research.submit`: write and submit own papers and articles | yes | | | yes | yes | yes |
| `research.review`: review papers assigned to them | | yes | | | | |
| `research.moderate`: read the queue, screen, ask for changes, handle reports | | | yes | yes | yes | yes |
| `research.edit`: edit details, assign reviewers, reject, corrections, categories | | | | yes | yes | yes |
| `research.publish`: approve, publish, archive, restore | | | | | yes | yes |
| `research.people`: verify or restrict researchers | | | | | yes | yes |
| `research.settings`: settings and policies | | | | | yes | yes |
| `roles.grant` (already existed) | | | | | | yes |

- Any signed-in user becomes an author by accepting the author terms.
- An admin who should review also needs the Reviewer role.
- Moderators and everyone to their right must have used two-step sign-in in this session. The setting
  `require_staff_mfa` controls this and starts switched on.
- Nobody can moderate, review or publish a paper they wrote, except that an admin may publish their own
  paper directly. It is then marked "Editorially published" and never "Peer reviewed".

### Workflow

```
draft -> submitted -> screening -> review -> approved -> published -> archived
              |            |          |
              +------------+----------+--> revision -> submitted
              +------------+----------+--> rejected
draft, submitted, screening, review, revision, approved --> withdrawn
```

Publishing needs: an approved paper (or an admin's direct publication), a processed PDF, the copyright and
AI declarations, every co-author's confirmation, and a file the scanner did not reject. If a scanner is
required in the settings, an unscanned file cannot be published either.

### "Peer reviewed"

The label is worked out by the database at publication and cannot be set by hand. All of these must hold:

1. At least the number of independent reviewers in the settings (two to start with; never below two)
   delivered a report on this paper.
2. Each declared no conflict of interest. None of them is an author, the submitter, or the person who approved it.
3. The person who approved the paper is not one of its authors.
4. The paper was approved after the last report came in.

Everything else says "Editorially published".

### Files and the two-page limit

1. The PDF goes to the server in 3 MB parts (Vercel's limit is 4.5 MB) and is put together in the private bucket.
2. It is refused if it is not a PDF, is too large or too long, is password protected, or contains scripts,
   launch actions, embedded files or XFA forms. If a virus scanner is configured it is scanned here.
3. Each page is drawn to a picture and its text is extracted. Readers only ever get these pages, never the PDF.
4. Each page request asks the database for that one page. Pages 1 and 2 are open; from page 3 an active account is needed.
5. The sign-in window opens over the reader, so the paper and page stay. If sign-in leaves the page (Google,
   or a confirmation email), the address holds the paper and page number.
6. The original can be downloaded only by signed-in readers, only if its licence allows copying, and only
   if a scanner found it clean. It passes through our server; there is no storage link.

Each page has real text next to its picture for screen readers, with a text view and zoom.

### Tables

`research_settings`, `research_policies`, `research_categories`, `research_tags`, `researchers`,
`research_papers`, `research_authors`, `research_versions`, `research_pages`, `research_supplements`,
`research_corrections`, `research_reviews`, `research_events`, `research_posts`, `research_bookmarks`,
`research_reading`, `research_reads`, `research_follows`, `research_blocks`, `research_notifications`,
`research_reports`, `research_limits`.

## 3. Roadmap

| Phase | Contents |
|---|---|
| 1 | Roles, tables, functions, private storage, two-step sign-in |
| 2 | Admin panel: overview, queue, paper desk, reviewers, people, categories, reports, audit, settings |
| 3 | Submission: drafts, upload, co-author consent, declarations, tracking, revision, withdrawal |
| 4 | Paper page, page-by-page reader, limit, citations, bookmarks, history |
| 5 | Researcher profiles, articles, follows, notifications, blocking, reporting |
| 6 | Search, filters, related papers, sitemap, search-engine metadata |

## 4. Switching it on

Do these in order. Nothing below has been done on the live project yet.

1. **Back up** the Supabase database (Dashboard → Database → Backups, or `supabase db dump`).
2. **Apply the migrations** in file order. `20261214100000_book_library.sql` and
   `20261217100000_knowledge_library.sql` come first if they are not applied yet, then:
   - `20261218100000_research_roles.sql` adds role names and has to finish on its own before the next one
   - `20261218100100_research_tables.sql`
   - `20261218100200_research_functions.sql`

   They only add things. The private storage bucket `research` is created by the migrations.
3. **Turn on two-step sign-in** in Supabase: Authentication → Multi-Factor → TOTP, enrol and verify.
4. **Enrol at once**: sign in, open `/account/security` and set up two devices. Until someone has enrolled,
   a stolen password is enough to enrol a device in their name, so every new editor should do this first.
5. Open `/admin/research`, check the subjects and settings, and read the policy texts before publishing anything.
   They were written for this platform, not by a lawyer.
6. Give people roles under People. A role takes effect at their next page load.

New visitors can only confirm an account once custom SMTP is set up in Supabase.

### Virus scanner (optional)

Without one, uploads still go through the checks above and readers only ever see pictures of pages, but
the original PDF and supplementary files can't be downloaded. To allow that, run a scanner and set
`RESEARCH_SCAN_URL` and `RESEARCH_SCAN_TOKEN`. The server POSTs the raw file with
`Authorization: Bearer <token>` and expects `200` for clean and `406` for infected. Anything else counts as "not
scanned". ClamAV behind a small HTTP wrapper does this without a licence fee. Files that were uploaded
before the scanner was set up stay unscanned until the author uploads a new version.

### If someone loses their second device

A super admin removes the factor in Supabase (Authentication → Users → the person → Factors). Check by
another channel that the request really comes from them.

If nobody can reach the desk, the owner can switch the requirement off in the SQL editor and back on afterwards:

```sql
update public.research_settings set require_staff_mfa = false;
```

### Backups and monitoring

Database backups do not contain the files in the `research` bucket. Copy that bucket separately. The
originals matter; page pictures can be drawn again from them. Errors are written to the Vercel log with the prefixes
`[research]` and `[mfa]`. Every staff action is in the audit log at `/admin/research/log`.

## 5. Tests

| What | Where |
|---|---|
| Every role against every function, other people's papers, two-step rule, peer-review rule, two-page limit | `lib/server/research/__tests__/permissions.test.ts` |
| Upload, refused PDFs, page pictures, scanner answers, downloads, origin checks | `lib/server/research/__tests__/files.test.ts` |
| Citations in five formats | `lib/research/__tests__/cite.test.ts` |
| Two-step sign-in up to the open desk | `lib/auth/__tests__/mfa.test.ts` |

They run on a local PostgreSQL (PGlite) with a stand-in for Supabase's sign-in and storage. They do not
prove that the hosted project is configured correctly.

Database time on a laptop with 5,000 made-up papers, median of 15 runs: newest papers 34 ms, word search 29 ms, part of a
word 25 ms, last page of the list 34 ms, subject filters 34 ms, one paper 90 ms, one page of a paper under 1 ms.

## 6. Known limits

- The first two pages are public, so anyone can copy them. A signed-in reader can photograph or save the pages they may read.
- Request limits for guests count per server instance. Limits for signed-in people are kept in the database.
- React sometimes doesn't show a refreshed page until something else on the page changes (seen with Next 15.5.29 in
  the production build only). `components/layout/router-pulse.tsx` gives it that change when the router's answer has
  arrived, so pages no longer reload themselves. It can go once Next.js fixes this.
- Blog pages at `/research/blogs` are older sample content and not part of this system. `/research/aiblogs` has its own (docs/ai-blogs.md).
