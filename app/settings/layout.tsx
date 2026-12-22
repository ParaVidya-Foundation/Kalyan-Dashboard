import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { btn } from "@/components/research/library/styles"
import { SettingsNav } from "@/components/settings/nav"
import { T } from "@/lib/i18n"
import { getSessionUser } from "@/lib/server/session"

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The middleware sends guests to /login. Every page below reads and changes only what belongs to the person asking. */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/settings")
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 font-inter text-stone-900 sm:px-6 sm:py-10">
      <h1 className="mb-5 font-playfair text-3xl font-semibold tracking-tight sm:text-4xl xl:mb-8"><T>Settings</T></h1>
      {user.status === "active" ? (
        <div className="grid gap-6 xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-12">
          <div className="min-w-0"><SettingsNav /></div>
          <div className="min-w-0 max-w-3xl space-y-6">{children}</div>
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white p-6">
          <p className="mb-4 font-medium"><T>Your account is suspended</T></p>
          <Link href="/account/appeal" className={btn("plain")}><T>Read why, or appeal</T></Link>
        </div>
      )}
    </div>
  )
}
