# Trying KALYAN with two devices

```powershell
pnpm demo
```

This builds the site (a few minutes the first time) and starts it with its own database in memory. The live site,
the live database and every key in `.env.local` stay out of it. Each start begins with fresh data.

- **This computer:** http://localhost:3020
- **A phone on the same Wi-Fi:** the address the command prints, such as `http://192.168.x.x:3020`

Three made-up people have complete profiles, one article and one paper each: `asha`, `vikram` and `meera`. Their
emails and the shared password are in [`scripts/demo-accounts.ts`](../scripts/demo-accounts.ts).

## What to try

1. Sign in as Asha on one device and as Vikram on the other.
2. On Vikram's device open `/asha` and follow. On Asha's device the bell and the follower count change by themselves.
3. Open the notification on Asha's device, then follow back.
4. Unfollow: the count falls on the other device too.

Unfollowing and following the same person again doesn't notify a second time that day. That is a rule of the site,
so nobody can be pestered this way.

## If the phone can't reach it

Windows Firewall may ask about Node.js the first time: allow it for the network you are on. Without that, use two
browsers on this computer (or one normal and one private window) to be two people.

`pnpm demo --build` builds again after a code change. `pnpm demo --local` keeps it off the Wi-Fi.

## How it works

`scripts/demo.ts` starts the local stand-in for Supabase (`test/support/local-supabase.ts`, with Realtime in
`local-realtime.ts`), fills it, and puts a small proxy before the production build. The build expects HTTPS; the
proxy removes that expectation so that a phone can use plain HTTP. Anybody on the same Wi-Fi can open the demo while
it runs, so put nothing real into it.
