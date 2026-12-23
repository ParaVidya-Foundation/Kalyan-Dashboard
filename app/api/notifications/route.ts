import { after } from "next/server"
import type { BellNews } from "@/lib/connect/types"
import { planMine, tick } from "@/lib/server/notices"
import { tooMany } from "@/lib/server/rate-limit"
import { asUser } from "@/lib/server/research/db"
import { answer, ok } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * GET: the signed-in person's unread count and newest notifications, for the bell. What is due is delivered first.
 * Once a day the next days are worked out after the answer; new notices then reach the bell through the live stream.
 */
export const GET = (request: Request) =>
  answer(async () => {
    const wait = tooMany(request, "search")
    if (wait) return wait
    const plan = await tick(request)
    if (plan) after(() => planMine().catch((e) => console.error("[notices] plan", e instanceof Error ? e.message : "failed")))
    return ok({ ...(await asUser<BellNews>("connect_bell")), ...(plan && { more: true }) })
  })
