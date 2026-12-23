import "server-only"
import { randomUUID } from "node:crypto"
import { after, type NextRequest, type NextResponse } from "next/server"
import { clientIpFrom } from "@/lib/auth/client-ip"
import { SITE_URL } from "@/lib/site"
import { CONSENT_COOKIE, EVENT_COOKIE, parseConsent, PIXEL_ID } from "@/lib/tracking"

const GRAPH = process.env.META_GRAPH_VERSION || "v25.0"

/**
 * An account was really made (its address is confirmed). Kept in a short cookie so that the next public page can
 * report it, and sent to Meta's Conversions API when the person allowed advertising. No name, email or birth
 * details are sent. Without consent nothing happens at all.
 */
export function reportNewAccount(request: NextRequest, response: NextResponse, method: string) {
  const consent = parseConsent(request.cookies.get(CONSENT_COOKIE)?.value)
  if (!consent || !(consent.analytics || consent.marketing)) return
  const eventId = randomUUID()
  // Not httpOnly: the page reads it. It holds the way of signing up and a random id, nothing else.
  response.cookies.set(EVENT_COOKIE, `${method}.${eventId}`, { path: "/", maxAge: 86_400, sameSite: "lax", secure: SITE_URL.startsWith("https:") })
  const token = process.env.META_CAPI_TOKEN
  if (!consent.marketing || !PIXEL_ID || !token) return
  const event = {
    event_name: "CompleteRegistration", event_time: Math.floor(Date.now() / 1000), event_id: eventId, action_source: "website", event_source_url: `${SITE_URL}/signup`,
    user_data: { client_ip_address: clientIpFrom(request.headers) ?? undefined, client_user_agent: request.headers.get("user-agent") ?? undefined, fbp: request.cookies.get("_fbp")?.value, fbc: request.cookies.get("_fbc")?.value },
  }
  after(async () => {
    try {
      const r = await fetch(`https://graph.facebook.com/${GRAPH}/${PIXEL_ID}/events`, {
        method: "POST", signal: AbortSignal.timeout(5000), headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ data: [event], ...(process.env.META_TEST_EVENT_CODE && { test_event_code: process.env.META_TEST_EVENT_CODE }) }),
      })
      if (!r.ok) console.error("[meta] event refused", r.status)
    } catch {
      console.error("[meta] event not sent")
    }
  })
}
