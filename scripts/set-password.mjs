// Sets a new password for one account when reset emails can't be sent. Run it yourself: node scripts/set-password.mjs
// It uses the key in .env.local, and what you type is neither shown nor stored.
import { readFileSync } from "node:fs"
import { createInterface } from "node:readline"
import { createClient } from "@supabase/supabase-js"

const env = (name) => readFileSync(".env.local", "utf8").match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "")
const ask = (question, hidden) =>
  new Promise((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    rl.question(question, (answer) => (rl.close(), hidden && console.log(), done(answer)))
    if (hidden) rl._writeToOutput = () => {}
  })

const email = (await ask("Email of the account: ")).trim().toLowerCase()
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false, autoRefreshToken: false } })
const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 })
if (error) throw new Error(error.message)
const user = data.users.find((u) => u.email?.toLowerCase() === email)
if (!user) { console.log("No account has this email. Nothing was changed."); process.exit(1) }
const password = await ask("New password (hidden): ", true)
if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) { console.log("Use at least 8 characters with letters and numbers. Nothing was changed."); process.exit(1) }
if (password !== (await ask("The same again (hidden): ", true))) { console.log("The two don't match. Nothing was changed."); process.exit(1) }
const { error: failed } = await db.auth.admin.updateUserById(user.id, { password })
console.log(failed ? `Not changed: ${failed.message}` : "Done. You can sign in with the new password.")
