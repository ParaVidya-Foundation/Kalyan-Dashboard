# KALYAN Connect

Professional profiles and a network for students, astrologers, researchers, teachers, authors and institutions.
There are no groups, feeds, posts, comments or messages, and members can't publish anything by themselves: papers,
articles and projects appear only after staff approve them.

## Where things are

| Page | What it does |
|---|---|
| `/people`, `/people/[slug]`, `/people/[slug]/network` | Search and suggestions, a profile, the lists its owner shares |
| `/network/…` | Own connections, requests, followers, following, blocked people |
| `/notifications` and the bell in the header | News, read or unread, and what to be told about |
| `/projects/…` | Listings, applying, inviting, contributors and credits |
| `/account/professional/…` | Edit the profile, its privacy and birth details, ask for checks |
| `/account/appeal` | The reason for a restriction, and appeals. Works for suspended accounts |
| `/admin/research/{verification,appeals,projects,people/[id]}` | Staff side, in the editorial desk |

Database: `20261219100000_connect_tables.sql` and `20261219100100_connect_functions.sql`. They build on the research
tables: `researchers` is the one professional profile, and follows, blocks, reports, notifications, roles and the
audit log are shared, not copied. Labels, input checks and output types are in `lib/connect/types.ts`.

## Who decides

The database. No role can read or write the Connect tables directly. Every page and action calls a function as the
signed-in person, and the function finds out who is asking, what they may see, and removes the rest before
answering. Nothing hidden is sent to the browser, so it can't be in the page source either.

A viewer is the owner, a connection, a member, a guest, or somebody who is blocked (in either direction), suspended
or restricted and sees nothing. A profile has an audience (everyone, members, connections, only me) and each section
can be narrower. A new profile starts at "only me".

## Birth details

Birth details live in `birth_charts`, which only their owner can read. Sharing is a separate choice in
`connect_birth` with five independent audiences: date, exact time, place, chart, and selected placements. All five
start private, and none of them can be wider than the profile itself.

- A shared chart is ten sign numbers, worked out on the server from the saved details. Degrees, coordinates, the
  time zone and the name on the chart are never shared.
- An astrologer can work out a date and an approximate time from a whole chart. The form says so.
- If the birth details change or are deleted, the shared chart stops showing until the owner saves the choice again.
- The owner's own profile page shows only what others could see.
- Staff pages never show birth details.

## Rules worth knowing

- A declined request can be sent again after 30 days. The sender isn't told that it was declined.
- A skill can be endorsed only by someone who has been a connection for a week and has a confirmed e-mail address. The
  owner can remove an endorsement for good.
- Green marks (identity, affiliation, qualification) exist only after an admin checked them. What the person sent as
  evidence is erased with the decision. Changing the affiliation removes its mark.
- Achievements are worked out from published papers, articles, readers and finished projects. Nobody can give one.
- A project is checked again after every edit. Credits are given by the lead and count once the contributor confirms.
- An appeal can't be decided by the person who made the decision (a super admin may) or by the person it is about.
- Requests, follows, endorsements, applications, reports and appeals have daily or monthly limits.
- Staff functions need a role and two-step sign-in, and write to the audit log.

## Tests

`npx vitest run lib/server/connect` runs on a local PostgreSQL with the real migrations. It asks each question as
owner, connection, follower, stranger, blocked person, guest and every staff role, with the same kind of request
somebody could make by hand. `pnpm test:db` is different: it writes to the hosted project.

## Switching it on

1. Make a backup of the database in the Supabase dashboard.
2. Apply the migrations that aren't applied yet, in order of their names: the research ones (`docs/research-platform.md`,
   section 4), then the two above.
3. Staff turn on two-step sign-in at `/account/security`.
4. Until e-mail sending (SMTP) is set up in Supabase, new people can't confirm their address, so they can't sign up or
   endorse anyone.

There are no new environment variables and no new paid services.
