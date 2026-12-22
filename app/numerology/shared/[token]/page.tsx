import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { LoShuReport } from "@/components/numerology/lo-shu-report"
import { T } from "@/lib/i18n"
import { sharedReport } from "@/lib/server/numerology"

export const dynamic = "force-dynamic"
/** Private links: not for search engines, and not passed on to other sites. */
export const metadata: Metadata = { title: "Shared Lo Shu Grid report | Kalyan", robots: { index: false, follow: false }, referrer: "no-referrer" }

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const report = await sharedReport((await params).token)
  if (!report) notFound()
  return (
    <div className="mx-auto w-full max-w-[80rem] pb-10">
      <h1 className="font-playfair text-3xl font-semibold text-stone-900 sm:text-4xl"><T>Shared Lo Shu Grid report</T></h1>
      <p className="no-print mb-6 mt-2 text-stone-600"><Link href="/numerology/lo-shu-grid" className="font-medium text-amber-800 underline underline-offset-2"><T>Calculate your own grid</T></Link></p>
      <LoShuReport report={report} />
    </div>
  )
}
