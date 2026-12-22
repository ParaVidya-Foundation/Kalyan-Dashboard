/**
 * `pnpm demo`: the whole site on this computer with three made-up people (demo-accounts.ts), to try
 * profiles, following and live notifications from two devices on the same Wi-Fi. See docs/demo.md.
 *
 * It shares nothing with the live site: the database lives in memory and starts afresh every time, and
 * every setting in .env.local is blanked, so no key, account or paid service of the project is used.
 *
 *   pnpm demo            build when needed, then start
 *   pnpm demo --build    build again (after changing code)
 *   pnpm demo --local    this computer only, not the Wi-Fi
 */
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { createServer, request as forward } from "node:http"
import { networkInterfaces } from "node:os"
import { parseEnv } from "node:util"
import sharp from "sharp"
import { computeBirthChart } from "../lib/astro/chart"
import { BODIES } from "../lib/connect/types"
import { openPaper } from "../lib/server/research/pdf"
import { textPdf } from "../test/support/book-files"
import { PUBLISHABLE_KEY, SECRET_KEY, startLocalSupabase, type LocalSupabase } from "../test/support/local-supabase"
import { DEMO_PASSWORD, PEOPLE } from "./demo-accounts"

const [PORT, APP_PORT, DB_PORT] = [3020, 3021, 54421]
const DIST = ".next-demo"
type Who = (typeof PEOPLE)[number]
type User = Awaited<ReturnType<LocalSupabase["createUser"]>>

const picture = (svg: string, w: number, h: number) => sharp(Buffer.from(svg)).resize(w, h).webp({ quality: 85 }).toBuffer()
/** A drawn figure, not a photo of anybody. */
const portrait = ({ colours: [a, b], figure }: Who) => {
  const hair = { long: '<path d="M118 330V190a82 82 0 0 1 164 0v140z" fill="#2b1d14"/>', short: '<path d="M126 196a74 80 0 0 1 148 0z" fill="#1f1611"/>', bun: '<circle cx="200" cy="92" r="34" fill="#33211a"/><path d="M122 210a78 86 0 0 1 156 0z" fill="#33211a"/>' }[figure]
  return picture(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/>${hair}<path d="M60 400c0-88 62-124 140-124s140 36 140 124z" fill="#fff" fill-opacity=".92"/><path d="M176 250h48v44a24 24 0 0 1-48 0z" fill="#b97a56"/><ellipse cx="200" cy="208" rx="56" ry="66" fill="#c98a63"/><path d="M144 196c6-52 106-52 112 0-24-22-88-22-112 0z" fill="#2b1d14"/><circle cx="180" cy="210" r="5" fill="#231815"/><circle cx="220" cy="210" r="5" fill="#231815"/><path d="M182 238q18 14 36 0" stroke="#7c3f2a" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`, 512, 512)
}
const cover = ({ colours: [a, b] }: Who) => {
  const stars = Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 379) % 1600}" cy="${(i * 211) % 400}" r="${1 + (i % 3)}" fill="#fff" fill-opacity="${0.25 + (i % 4) / 6}"/>`).join("")
  const rings = [90, 140, 190].map((r) => `<circle cx="1280" cy="200" r="${r}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>`).join("")
  return picture(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 400"><defs><linearGradient id="g" x2="1"><stop stop-color="#0f172a"/><stop offset=".6" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1600" height="400" fill="url(#g)"/>${stars}${rings}</svg>`, 1600, 400)
}

async function seed(local: LocalSupabase) {
  const rpc = async (who: User | null, fn: string, args: object = {}) => {
    const reply = await fetch(`${local.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", apikey: who ? PUBLISHABLE_KEY : SECRET_KEY, ...(who ? { authorization: `Bearer ${local.token(who, "aal2")}` } : {}) }, body: JSON.stringify(args) })
    const text = await reply.text()
    if (!reply.ok) throw new Error(`${fn}: ${text}`)
    return text ? JSON.parse(text) : null
  }
  // Checks the papers and articles, as an editor would. Its password is random and shown to nobody.
  const editor = await local.createUser("editor@kalyan.test", { role: "admin", name: "Demo Editor" })
  const users: User[] = []

  for (const who of PEOPLE) {
    const user = await local.createUser(who.email, { password: DEMO_PASSWORD, name: who.name })
    users.push(user)
    await rpc(user, "connect_join", { p_name: who.name, p_kind: who.kind })
    await rpc(user, "research_join", { p_name: who.name })
    if ((await rpc(user, "connect_me")).slug !== who.username) await rpc(user, "connect_username_set", { p_slug: who.username })
    const { headline, biography, systems, expertise, interests, skills, languages, affiliation, affiliations, education, experience, city, region, country } = who
    await rpc(user, "connect_profile_save", { p: { name: who.name, kind: who.kind, headline, biography, systems, expertise, interests, skills, languages, affiliation, affiliations, education, experience, city, region, country, orcid: null, links: [{ label: "Website", url: who.website }], audience: "public", privacy: { photo: "public" }, showMetrics: true, allowFollow: true } })
    await rpc(user, "connect_credential_add", { p: { kind: "qualification", ...who.qualification, evidence: "Demo entry" } })

    const [photo, wide] = [`${user.id}/${randomUUID()}.webp`, `${user.id}/cover/${randomUUID()}.webp`]
    local.files.set(`avatars/${photo}`, await portrait(who))
    local.files.set(`avatars/${wide}`, await cover(who))
    await rpc(null, "connect_cover_set", { p_user: user.id, p_path: wide })

    // The account's own birth details stay private; the profile shows only the placements chosen here.
    const { gender, date, time, place, latitude, longitude } = who.birth
    await local.pg.query("insert into profile_details (user_id, avatar_path, onboarded_at, birth_consent_at, birth_consent_version) values ($1, $2, now(), now(), '2026-12-12') on conflict (user_id) do update set avatar_path = excluded.avatar_path, onboarded_at = now(), birth_consent_at = now(), birth_consent_version = '2026-12-12'", [user.id, photo])
    await local.pg.query("insert into birth_charts (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone) values ($1, true, $2, $3, $4, $5, $6, $7, $8, 'Asia/Kolkata')", [user.id, who.name, gender, date, time, place, latitude, longitude])
    const chart = computeBirthChart({ name: who.name, gender, date, time, place: { name: place, latitude, longitude, timezone: "Asia/Kolkata" } })
    const signs = Object.fromEntries(BODIES.map((b) => [b, b === "Ascendant" ? chart.ascendant.sign : chart.planets.find((p) => p.id === b)!.sign]))
    await rpc(user, "connect_birth_save", { p: { date: "private", time: "private", place: "private", chart: "followers", placements: "public", show: ["Ascendant", "Moon", "Sun"], signs } })

    const body = `This is a demo article by a made-up person.\n\n## In short\n\n${who.article.points.map((p) => `- ${p}`).join("\n")}\n\n## Why it helps\n\n${who.article.summary} Small habits like these are easy to check afterwards, by the writer and by everybody else. They cost a few minutes and save a long discussion later.`
    const post = await rpc(user, "research_post_save", { p_id: null, p_submit: true, p: { title: who.article.title, summary: who.article.summary, body } })
    await rpc(editor, "research_post_decide", { p_id: post, p_action: "publish", p_note: null })
    await paper(who, user)
  }

  async function paper({ paper: about, name, affiliation }: Who, user: User) {
    const id = await rpc(user, "research_draft_save", { p_id: null, p: { title: about.title, abstract: "This is a demo paper, written to show how a paper looks on the page and how it links to its author's profile. It reports no real study: there were no participants, no charts were collected and nothing in it is a finding. The pages say so again. Its only purpose is to let you open a paper, read its details and follow the link from the author's name to the author's profile. Please don't cite it.", keywords: about.keywords, type: about.type, categories: [about.category], tags: [], language: "en", licence: "cc-by-4.0", methodology: { ayanamsha: "Lahiri (Chitrapaksha)", houseSystem: "Whole sign", ephemeris: "None: no charts were calculated", statistics: "None: this is a demo" }, references: [{ text: "Example, A. (2020). A reference made up for this demo." }], aiUsed: false, aiStatement: null, funding: "None", competingInterests: null, authors: [{ me: true, name, affiliation, corresponding: true }] } })
    const version = await rpc(user, "research_version_start", { p_paper: id, p_note: "First version" })
    const pages = [
      { header: about.title, footer: "1", lines: [about.title, "", name, affiliation, "", "Abstract", "This is a demo paper. It reports no real study and", "shows only how a paper looks in the reader."] },
      { header: about.title, footer: "2", lines: ["1. Question", "A real paper states its question here.", "", "2. Method", "A real paper says how its charts were collected and", "which rules were fixed in advance."] },
      { header: about.title, footer: "3", lines: ["3. Results", "There are no results: this is a demo.", "", "4. Limits", "Everything in this file was made up."] },
    ]
    const pdf = textPdf(pages)
    const opened = await openPaper(new Uint8Array(pdf), 120)
    local.files.set(`research/papers/${version}/original.pdf`, pdf)
    for (let n = 1; n <= pages.length; n++) {
      const page = await opened.page(n)
      local.files.set(`research/papers/${version}/${n}.webp`, page.image)
      await local.pg.query("insert into research_pages values ($1, $2, $3, $4, $5)", [version, n, page.text, page.width, page.height])
    }
    await local.pg.query("update research_versions set status = 'processing', page_count = $2, pages_done = $2, scan = 'clean', original_path = $3, bytes = $4 where id = $1", [version, pages.length, `papers/${version}/original.pdf`, pdf.length])
    await rpc(null, "research_version_ready", { p_version: version })
    await rpc(user, "research_declare", { p_id: id, p: { original: true, rights: true, ethics: true, holder: "The authors" } })
    await rpc(user, "research_submit", { p_id: id, p_message: null })
    for (const step of ["screen", "approve", "publish"]) await rpc(editor, "research_decide", { p_id: id, p_action: step })
  }

  // Meera follows the other two. They don't follow each other yet: that is what there is to try.
  const [asha, vikram, meera] = users
  for (const u of [asha, vikram]) await rpc(meera, "connect_follow", { p_user: u.id, p_on: true })
  await local.pg.query("update research_notifications set read_at = now()").catch(() => {})
}

/**
 * The app is built for HTTPS, as on the live site; phones on the Wi-Fi reach this computer over plain
 * HTTP. This door between them takes away what would send them to HTTPS. For the demo only.
 */
function door(host: string) {
  const server = createServer((request, response) => {
    const inner = forward({ host: "127.0.0.1", port: APP_PORT, path: request.url, method: request.method, headers: { ...request.headers, "x-forwarded-proto": "https", "x-forwarded-host": request.headers.host ?? "", "x-forwarded-for": request.socket.remoteAddress ?? "" } }, (answer) => {
      const headers = { ...answer.headers }
      delete headers["strict-transport-security"]
      const csp = headers["content-security-policy"]
      if (typeof csp === "string") headers["content-security-policy"] = csp.replace(/;?\s*upgrade-insecure-requests/, "")
      if (headers["set-cookie"]) headers["set-cookie"] = headers["set-cookie"].map((c) => c.replace(/;\s*secure/gi, ""))
      if (headers.location) headers.location = headers.location.replace(`https://${request.headers.host}`, `http://${request.headers.host}`)
      response.writeHead(answer.statusCode ?? 502, headers)
      answer.pipe(response)
    })
    inner.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502, { "content-type": "text/plain" }).end("The app is still starting. Please try again in a moment.")))
    response.on("close", () => response.writableFinished || inner.destroy())
    request.pipe(inner)
  })
  server.keepAliveTimeout = 65_000
  return new Promise<void>((resolve, reject) => server.on("error", reject).listen(PORT, host, resolve))
}

/** This computer's own addresses on the home network, not those of virtual adapters. */
const addresses = () => Object.entries(networkInterfaces()).filter(([name]) => !/virtual|vethernet|wsl|loopback|vmware/i.test(name)).flatMap(([, list]) => list ?? []).filter((a) => a.family === "IPv4" && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map((a) => a.address)

async function main() {
  const flags = new Set(process.argv.slice(2))
  const live = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {}
  const env = {
    ...process.env,
    // Empty, not missing: Next.js loads .env.local for names that are not set.
    ...Object.fromEntries(Object.keys(live).map((name) => [name, ""])),
    SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: SECRET_KEY,
    NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`, NEXT_DIST_DIR: DIST, NEXT_TSCONFIG: "tsconfig.demo.json", NODE_ENV: "production",
  } as unknown as NodeJS.ProcessEnv
  const next = (...args: string[]) => spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], { stdio: "inherit", env })

  if (flags.has("--build") || !existsSync(`${DIST}/BUILD_ID`)) {
    console.info("Building the site for the demo. This takes a few minutes the first time.")
    const code = await new Promise<number | null>((resolve) => next("build").on("exit", resolve))
    if (code !== 0) throw new Error("The build failed.")
  }
  const local = await startLocalSupabase({ port: DB_PORT })
  await seed(local)
  const app = next("start", "-H", "127.0.0.1", "-p", String(APP_PORT))
  await door(flags.has("--local") ? "127.0.0.1" : "0.0.0.0")
  const stop = () => (app.kill(), process.exit(0))
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, stop)
  app.on("exit", (code) => process.exit(code ?? 1))

  const where = flags.has("--local") ? [] : addresses()
  console.info(`\nKALYAN demo is ready.\n  This computer:        http://localhost:${PORT}\n${where.map((a) => `  Phone on this Wi-Fi:  http://${a}:${PORT}\n`).join("")}\nAccounts (made up; nothing here touches the live site):\n${PEOPLE.map((p) => `  ${p.email.padEnd(22)} /${p.username}`).join("\n")}\n  Password for all three: see DEMO_PASSWORD in scripts/demo-accounts.ts\n\nCtrl+C stops it. Every start begins with fresh data.\n`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
