import type { BellNews } from "@/lib/connect/types"
import { tooMany } from "@/lib/server/rate-limit"
import { asUser } from "@/lib/server/research/db"
import { answer, ok } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET: the signed-in person's unread count and newest notifications, for the bell. */
export const GET = (request: Request) => answer(async () => tooMany(request, "search") ?? ok(await asUser<BellNews>("connect_bell")))
