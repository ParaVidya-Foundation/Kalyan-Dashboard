# KALYAN Connect

Professional profiles and a network for students, astrologers, researchers, teachers, authors and institutions.
Following is the only relationship: there are no connection requests. Two people who follow each other are shown as
"mutual". There are no groups, feeds, posts, comments, messages or stories, and members can't publish anything by themselves: papers,
articles and projects appear only after staff approve them.

## Where things are

| Page | What it does |
|---|---|
| `/people`, `/[username]`, `/[username]/network` | Search and suggestions, a profile, the lists its owner shares |
| `/network/…` | Own followers (with Follow back and Remove), following, blocked people |
| `/notifications` and the bell in the header | News, read or unread, and what to be told about |
| `/projects/…` | Listings, applying, inviting, contributors and credits |
| `/account/professional/…` | Edit the profile and username, its privacy and birth details, preview it as a visitor, ask for checks |
| `/welcome` | First-run setup; one step asks whether to show astrology details, each one private unless chosen |
| `/api/live` | Live updates for the bell and follow counts (see below) |
| `/account/appeal` | The reason for a restriction, and appeals. Works for suspended accounts |
| `/admin/research/{verification,appeals,projects,people/[id]}` | Staff side, in the editorial desk |

Database: `20261219100000_connect_tables.sql`, `20261219100100_connect_functions.sql` and
`20261221100000_connect_follow_only.sql` (follows instead of connections, usernames, live updates) and
`20261222100000_usernames.sql` (a username for every account, not only professional profiles). They build on the research
tables: `researchers` is the one professional profile, and follows, blocks, reports, notifications, roles and the
audit log are shared, not copied. Labels, input checks and output types are in `lib/connect/types.ts`.

## Who decides

The database. No role can read or write the Connect tables directly. Every page and action calls a function as the
signed-in person, and the function finds out who is asking, what they may see, and removes the rest before
answering. Nothing hidden is sent to the browser, so it can't be in the page source either.

A viewer is the owner, a follower, a member, a guest, or somebody who is blocked (in either direction), suspended
or restricted and sees nothing. A profile has an audience (everyone, members, only me) and each section can be
narrower, down to "my followers". A new profile, and the photo on it, starts at "everyone"
(`20261225100000_public_by_default.sql`); birth details start private, and the lists of
followers are for signed-in members (`20261231110000_lists_for_members.sql`).
Every account gets one, as "Member", as soon as its e-mail address is confirmed and it has a name; a name that is an
e-mail address doesn't count. Anyone who may see a profile can follow it, so
"my followers" protects only a little more than "members"; owners can remove a follower or block them.

## Birth details

Birth details live in `birth_charts`, which only their owner can read. Sharing is a separate choice in
`connect_birth` with five independent audiences (everyone, followers, only me): date, exact time, place, chart, and
selected placements. All five start private, and none of them can be wider than the profile itself. Saved Kundlis are
never shown through a profile.

- A shared chart is ten sign numbers, worked out on the server from the saved details. Degrees, coordinates, the
  time zone and the name on the chart are never shared.
- An astrologer can work out a date and an approximate time from a whole chart. The form says so.
- If the birth details change or are deleted, the shared chart stops showing until the owner saves the choice again.
- The owner's own profile page shows only what others could see.
- Staff pages never show birth details.

## Rules worth knowing

- A follow is one row (follower, person); following twice changes nothing, and nobody can follow themselves. The
  person followed is told at most once a day per follower; an unfollow tells nobody and removes that notification.
- Every account has a username, and it is the profile address: `/asha`. `/profile`, `/people/asha` and
  `/research/researchers/asha` lead there. `lib/usernames.ts` lists the page names nobody can take, and the migration
  keeps the same list: **add a new top-level page to both.** 3 to 30 lower-case letters, digits and single hyphens, 3 changes a month. An old
  username keeps redirecting to the profile and can't be taken by anyone else.
- People search is alphabetical with checked profiles first, never by follower count. Suggestions name their reason.
- A skill can be endorsed only by someone who has followed the owner, and been followed back, for a week, with a
  confirmed e-mail address. An unfollow removes it. The owner can remove an endorsement for good.
- Green marks (identity, affiliation, qualification) exist only after an admin checked them. What the person sent as
  evidence is erased with the decision. Changing the affiliation removes its mark.
- Achievements are worked out from published papers, articles, readers and finished projects. Nobody can give one.
- A project is checked again after every edit. Credits are given by the lead and count once the contributor confirms.
- An appeal can't be decided by the person who made the decision (a super admin may) or by the person it is about.
- Follows, endorsements, username changes, applications, reports and appeals have hourly, daily or monthly limits.
- Staff functions need a role and two-step sign-in, and write to the audit log.

## Live updates

The database announces "something changed" on a private Realtime channel per person (`user:<id>`): `network` to both
people when a follow starts or ends, `bell` when a notification arrives, is read or goes away. The message carries no
data. `/api/live` listens to the signed-in person's own channel with their own session and passes the event name to
the browser as server-sent events; the bell then asks for news, and profile and network pages reload their data. The
Supabase keys stay on the server. A Realtime policy on `realtime.messages` lets a person join only their own channel.
Without Realtime (not set up, or the stream fails) `/api/live` answers 204 and the bell keeps asking every two minutes.
Each stream lasts 50 seconds and runs only while the tab is visible.

## Not built, on purpose

Matrimonial features are not part of Connect. The profile holds professional details only, and birth details are a
separate, permission-controlled table. A future matrimonial feature would need its own tables, adult-only (18+)
opt-in, separate consent and its own visibility settings, and must not read Connect or birth data without that
consent. Nothing here collects marital status or partner preferences or scores compatibility between members.

## Tests

`npx vitest run lib/server/connect` runs on a local PostgreSQL with the real migrations. It asks each question as
owner, mutual follower, follower, stranger, blocked person, guest and every staff role, with the same kind of request
somebody could make by hand. `pnpm test:db` is different: it writes to the hosted project.

## Switching it on

1. Make a backup of the database in the Supabase dashboard.
2. Apply the migrations that aren't applied yet, in order of their names: the research ones (`docs/research-platform.md`,
   section 4), then the three above.
3. In the Supabase dashboard's Realtime settings, make channels private-only if that option is offered (the
   migration's policy then decides who may listen). If Realtime is off, the bell falls back to asking every two minutes.
4. Staff turn on two-step sign-in at `/account/security`.
5. Until e-mail sending (SMTP) is set up in Supabase, new people can't confirm their address, so they can't sign up or
   endorse anyone.

There are no new environment variables and no new paid services.
