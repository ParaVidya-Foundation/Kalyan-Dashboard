import type { Metadata } from "next"
import Link from "next/link"
import { ProfileTabs } from "@/components/connect/tabs"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import { loadMe } from "@/lib/server/connect/me"
import { getSessionUser } from "@/lib/server/session"

export const metadata: Metadata = { title: "Professional profile", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The middleware sends guests to /login; the database refuses everything else they might try. */
export default async function ProfessionalLayout({ children }: { children: React.ReactNode }) {
  const me = await loadMe()
  if (!me) {
    const suspended = (await getSessionUser().catch(() => null))?.status === "suspended"
    return <div className={MAIN}>{suspended ? <Empty title="Your account is suspended"><Link href="/account/appeal" className={btn("plain", "mt-3")}><T>Read why, or appeal</T></Link></Empty> : <Unavailable />}</div>
  }
  return (
    <div className={MAIN}>
      <Heading title="Professional profile"><T>What other people see about you. It is separate from your private account details.</T></Heading>
      {me.profile?.restricted && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950"><T>Your profile is restricted: nobody else can see it.</T> <Link href="/account/appeal" className={LINK}><T>Read why, or appeal</T></Link></p>}
      {me.profile && <ProfileTabs />}
      {children}
    </div>
  )
}
