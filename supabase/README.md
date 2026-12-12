# Supabase (database + auth)

Kalyan's backend plan is in [../docs/backend-plan.md](../docs/backend-plan.md).

- `config.jsonc`: local stack and auth settings. Changes from the CLI defaults:
  - email confirmation required
  - password minimum 8 characters, letters and digits
  - re-authentication for password changes
  - manual identity linking enabled (Phase 3)
  - redirect URLs for `localhost:3000`

  Push auth settings to the hosted project with `pnpm exec supabase config push` once it is linked.
- `migrations/`: SQL migrations, applied in filename order. Each schema change is a new forward migration; applied files are never edited.
- `seed.sql`: local development data only. No real user data or secrets.
- `.temp/` and `.branches/`: local CLI state (gitignored).

The app talks to Supabase only from the server (`lib/server/`). Credentials go in `.env.local`; see `../.env.example`.
