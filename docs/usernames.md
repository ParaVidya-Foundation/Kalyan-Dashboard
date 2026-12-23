# Names, usernames and passwords

## Usernames

- Everyone gives a first and a last name; a middle name is optional. The username field is filled with `first-last`. If that is taken, the next combination of the person's own name is offered: middle initial, middle name, initials. Numbers are never added.
- A new username has 3 to 30 letters or single hyphens. Case doesn't matter. Two names that only differ in hyphens, or in look-alikes such as 0 and o, count as the same.
- Older usernames with digits stay as they are.
- Page addresses and words such as admin, support, official and Kalyan's own services are reserved: `private.username_reserved` and `private.username_state`, mirrored in `lib/usernames.ts`.
- A name that poses as Kalyan or its staff, or mixes scripts to look like another, is refused in the database as well as in the form. Nobody checks identity documents, so a person can still give a false ordinary name.
- The username is only the public address. Everything in the database points to the account's fixed id.
- It can be changed 3 times in a month. Old addresses stay with their owner and lead to the new one.
- During sign-up the chosen username is kept with the account and given out when the email is confirmed. "Taken" therefore never tells whether an email has an account, and nobody can hold names with addresses they don't own. If somebody else confirms the same username first, the next free combination is given.
- The check while typing is `POST /api/auth/username`, at most 60 a minute for each visitor. The database decides again on saving.

## Forgotten password

1. `/forgot-password` always gives the same answer, after the same time, whether or not the account exists. "Send again" waits 60 seconds.
2. The email links to `/auth/confirm?token_hash=…&type=recovery`, which leads to `/reset-password`. Opening it uses nothing up and signs nobody in, so mail scanners can't spoil it. It works on any device.
3. The link is used up when the new password is sent. It works once and for an hour (Supabase's setting). A used or old link leads to a form for a new one.
4. Other devices are signed out. An account with two-step sign-in must also enter its code.

Supabase > Authentication > Emails > Reset password must contain this link:

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account/update-password">Reset password</a>
```

Changing a known password from the settings asks for the current one, as Supabase requires.

## Tests

`npx vitest run lib/server/__tests__/password.test.ts lib/server/connect/__tests__/usernames.test.ts` and `e2e/auth.spec.ts` in a browser. Supabase's sign-in service is imitated in both.
