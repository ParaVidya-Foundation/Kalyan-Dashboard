import type { Metadata } from "next"
import Link from "next/link"
import { TimerReset } from "lucide-react"
import { KundliForm } from "@/components/forms/kundli-form"
import MovingGradient from "@/components/common/MovingGradient"
import { PreviousKundli } from "@/components/users/previous-kundli"
import { T } from "@/lib/i18n"
import { pageMetadata } from "@/lib/seo"

const title = "Kundli Generator: Vedic Birth Chart | Kalyan"
export const metadata: Metadata = {
  ...pageMetadata({
    title,
    description: "Create a Kundli from your date, time and place of birth: the Lagna chart, divisional charts, dashas, yogas and planetary strength in Vedic astrology.",
    path: "/",
    image: "kundli",
  }),
  title: { absolute: title },
}

export default function HomePage() {
  return (
    <div className="font-app relative px-4 py-10 sm:px-6 sm:py-14 lg:py-20">
      <MovingGradient />
      {/* Ends where the form ends, at every width. */}
      <div className="relative z-20 mx-auto mb-6 flex max-w-lg justify-end sm:absolute sm:inset-x-6 sm:top-1.5 sm:mb-0 lg:top-5 lg:max-w-7xl">
      <Link
        href="/birth-time-rectification"
        className="group flex min-h-11 w-fit items-center gap-2.5 rounded-full border border-amber-200 bg-white/85 py-1.5 pl-1.5 pr-4 text-sm font-medium text-stone-800 shadow-[0_8px_24px_-14px_rgba(120,80,10,0.5)] outline-none backdrop-blur transition-[border-color,transform] duration-200 hover:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-500 motion-safe:hover:-translate-y-0.5"
      >
        <span className="grid size-8 place-items-center rounded-full bg-amber-100 text-amber-800"><TimerReset className="size-[18px] transition-transform duration-500 motion-safe:group-hover:-rotate-45" aria-hidden /></span>
        <T>Unsure of the birth time?</T>
      </Link>
      </div>
      {/* Phones: heading, form, previous kundlis. Wide screens: the form has its own column. */}
      <div className="mx-auto grid w-full max-w-lg grid-cols-[minmax(0,1fr)] gap-8 lg:max-w-7xl lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:grid-rows-[auto_1fr] lg:gap-x-16 lg:gap-y-10">
        <header className="text-center lg:pt-4 lg:text-left">
          <h1 className="text-balance font-playfair text-4xl leading-tight text-stone-900 sm:text-5xl lg:text-6xl"><T>Kundli Generator</T></h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-base text-stone-700 sm:text-lg lg:mx-0 lg:mt-5">
            <T>Generate accurate and detailed Vedic astrology charts with professional-grade calculations and insights.</T>
          </p>
        </header>
        <div className="relative z-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <KundliForm />
        </div>
        <PreviousKundli />
      </div>
    </div>
  )
}
