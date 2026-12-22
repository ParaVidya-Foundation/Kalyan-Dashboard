import { NextResponse } from "next/server"
import { enabledProviders } from "@/lib/server/oauth"

export const dynamic = "force-dynamic"

/** Which "Continue with …" buttons to show, for the sign-in window on static pages. */
export async function GET() {
  return NextResponse.json({ providers: await enabledProviders() }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } })
}
