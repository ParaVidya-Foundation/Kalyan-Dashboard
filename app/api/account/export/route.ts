import { asUser, ResearchError } from "@/lib/server/research/db"

export const dynamic = "force-dynamic"

/** Everything the account holds, as the settings page's "Download my data" asks for it. Only ever the caller's own. */
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" }
  try {
    return Response.json(await asUser("account_export"), { headers })
  } catch (error) {
    return Response.json({ error: "Your data couldn't be collected. Please try again." }, { status: error instanceof ResearchError ? error.status : 500, headers })
  }
}
