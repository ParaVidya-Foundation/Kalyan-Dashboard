import "server-only"
import { describeDevice } from "@/lib/account/devices"
import { planNotices, SharedDays, type Subject } from "@/lib/notices/plan"
import { DEFAULTS, settingsSchema, type NoticeCentre, type NoticeSettings, type Reminder } from "@/lib/notices/types"
import { listAccountCharts } from "./profile-data"
import { asServer, asUser, ResearchError } from "./research/db"
import { getSessionUser } from "./session"

/**
 * The server side of the Notification Centre (docs/notifications.md). Birth details are read as the person themself,
 * through Row-Level Security; only the finished notices are written with the server's key, so a browser can't make
 * any up. Everything here is quiet until migration 20270104100000 is applied: the bell works as before.
 */
type Row = { settings: unknown; revision: number; consent: boolean; reminders: Reminder[] }
const shared = new SharedDays()

/** Choices as they were saved. What is missing or no longer valid falls back to the defaults, one by one. */
export function readSettings(saved: unknown): NoticeSettings {
  const given = saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {}
  const all = settingsSchema.safeParse({ ...DEFAULTS, ...given })
  if (all.success) return all.data
  const good = Object.entries(settingsSchema.shape).flatMap(([k, field]) => {
    const one = field.safeParse(given[k])
    return one.success ? [[k, one.data]] : []
  })
  return { ...DEFAULTS, ...Object.fromEntries(good) }
}

async function ownBirth(consent: boolean): Promise<Subject["birth"]> {
  const own = consent ? (await listAccountCharts())?.find((c) => c.isSelf) : undefined
  return own ? { input: own.input, options: own.options } : null
}

export async function getNoticeCentre(): Promise<NoticeCentre | null> {
  const row = await asUser<Row>("notices_centre").catch(() => null)
  if (!row) return null
  const birth = await ownBirth(row.consent)
  return { settings: readSettings(row.settings), birthPlace: birth && { name: birth.input.place.name, timezone: birth.input.place.timezone }, reminders: row.reminders }
}

/** Works out the signed-in person's next days and stores them. */
export async function planMine(now = Date.now()): Promise<void> {
  const user = await getSessionUser()
  if (!user) return
  const row = await asUser<Row>("notices_centre")
  const notices = planNotices({ settings: readSettings(row.settings), birth: await ownBirth(row.consent) }, now, shared)
  await asServer("notices_store", { p_user: user.id, p_revision: row.revision, p_notices: notices })
}

/** Delivers what is due. True when the next days should be worked out again; the caller does that after answering. */
export async function tick(request: Request): Promise<boolean> {
  const seen = describeDevice(request.headers.get("user-agent"))
  const device = seen && `${seen.browser ?? "Browser"}|${seen.system ?? "Device"}`
  try {
    return (await asUser<{ plan: boolean }>("notices_tick", { p_device: device })).plan
  } catch (error) {
    // Not set up yet, or a guest. The bell says so itself where it matters.
    if (error instanceof ResearchError) return false
    throw error
  }
}

/** After a change of password or address. Never stands in the way of the change itself. */
export async function noteSecurity(what: "password" | "email"): Promise<void> {
  await asUser("notices_security", { p_what: what }).catch(() => null)
}
