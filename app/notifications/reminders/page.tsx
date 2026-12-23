import type { Metadata } from "next"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { Reminders } from "@/components/notices/reminders"
import { Heading, Unavailable } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import { getNoticeCentre } from "@/lib/server/notices"

export const metadata: Metadata = { title: "Reminders", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function RemindersPage() {
  const centre = await getNoticeCentre()
  return (
    <div className={MAIN}>
      <Heading title="Reminders" action={<Link href="/notifications" className={btn("plain")}><ChevronLeft aria-hidden /><T>Notifications</T></Link>}>
        <T>They arrive under the bell while you use Kalyan. Kalyan doesn't send them by email or to your phone.</T>
      </Heading>
      {centre ? <Reminders items={centre.reminders} zone={centre.settings.place?.timezone ?? centre.birthPlace?.timezone ?? null} /> : <Unavailable />}
    </div>
  )
}
