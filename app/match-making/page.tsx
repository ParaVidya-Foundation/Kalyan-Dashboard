import type { Metadata } from "next"
import MovingGradient from "@/components/common/MovingGradient"
import { MatchMakingForm } from "@/components/forms/match-making-form"
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "Match Making",
  description: "Compare two birth charts: Guna Milan, Mangal dosha, the seventh house, Venus, Jupiter and the Navamsha.",
  alternates: { canonical: "/match-making" },
}

export default function MatchMakingPage() {
  return (
    <div className="px-4 py-10 font-inter sm:px-6 sm:py-14">
      <MovingGradient />
      <div className="mx-auto w-full max-w-5xl">
        <header className="mx-auto mb-8 max-w-xl text-center sm:mb-10">
          <h1 className="text-balance font-playfair text-4xl leading-tight text-stone-900 sm:text-5xl"><T>Match Making</T></h1>
          <p className="mt-3 text-pretty text-base text-stone-700 sm:text-lg"><T>Import two saved kundlis or enter birth details to see how the charts fit together.</T></p>
        </header>
        <MatchMakingForm />
      </div>
    </div>
  )
}
