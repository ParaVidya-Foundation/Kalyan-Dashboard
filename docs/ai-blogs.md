# AI Blogs

`/research/aiblogs` shows articles written by a few named administrators, followed by the placeholders that were there before
(`components/research/aiblogs/view.tsx`; remove `demoPosts` once there are enough articles). A published article is at `/research/aiblogs/<address>`,
in the design of the sample page `AIBlogPage`.

## Who may write

Only accounts whose **confirmed** e-mail address is in the table `ai_blog_admins`. Roles of the site don't count: a super admin who isn't listed has no
access. Where the site asks its staff for two-step sign-in (`research_settings.require_staff_mfa`), it is needed here too.

The addresses are personal data and this repository is public, so they are never written into a file here. Add them in the Supabase SQL editor, in small letters:

```sql
insert into public.ai_blog_admins (email) values ('someone@example.org') on conflict do nothing;
delete from public.ai_blog_admins where email = 'someone@example.org'; -- works at once
```

The button "Manage AI Blogs" asks `/api/aiblogs/me` and only signed-in people ask. It protects nothing by itself: every `ai_blog_*` function starts with
`private.ai_blog_must()`.

## What is shared with the members' blog, and what isn't

| Shared | Separate |
| --- | --- |
| The editor, dashboard, autosave, history, recovery, preview and picture processing. `lib/blogs/desks.ts` holds the addresses of each blog; components take `desk="ai"` | All nine tables (`ai_blogs`, `ai_blog_*`), the `ai-blogs` bucket, the functions, categories, addresses, the log, the cache tag and `/api/aiblogs` |

The desk at `/admin/aiblogs` is common property: every listed administrator may edit, publish or delete every article. If two of them work on the same
text, the second to save is asked which text to keep, and the other stays in the list of versions. There is no review step; publishing is direct or on a date.
The log (`ai_blog_actions`) can only grow.

## Database

`supabase/migrations/20270101100000_ai_blogs.sql`. To undo: `docs/ai-blogs-rollback.sql` (deletes every article). Until it is applied, the page shows
its placeholders and nobody sees the button.

Tests: `lib/server/blog/__tests__/ai.test.ts` (rights, separation, handlers, undo) and `e2e/aiblogs.spec.ts` (seven screen sizes, who sees what, publishing).
