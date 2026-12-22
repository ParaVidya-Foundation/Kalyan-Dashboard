import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ProgressDashboard } from "@/components/education/progress/progress-dashboard"
import { Unavailable } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import { PATH_HREF } from "@/lib/education/course"
import { loadProgress } from "@/lib/server/education/progress"
import { getSessionUser } from "@/lib/server/session"

export const metadata: Metadata = { title: "Your learning path", robots: { index: false, follow: true } }
export const dynamic = "force-dynamic"

/** Your own progress. The stages below it are open to guests, so the sign-in is asked for here and not in the middleware. */
export default async function YourTestPage() {
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") redirect(`/login?next=${encodeURIComponent(PATH_HREF)}`)
  const progress = await loadProgress()
  return progress ? <ProgressDashboard progress={progress} /> : <div className={MAIN}><Unavailable /></div>
}
