"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Home } from "lucide-react"
import { btn, LINK } from "@/components/research/library/styles"
import { useTr } from "@/lib/i18n"
import { LostPlanet } from "./lost-planet"
import { FindPage } from "./search"

const PLACES = [
  { href: "/dashboard", label: "Dashboard", desc: "Everything for the open Kundli" },
  { href: "/match-making", label: "Match Making", desc: "Compare two charts for marriage" },
  { href: "/research", label: "Research", desc: "Papers, reviews and the people behind them" },
  { href: "/education", label: "Education", desc: "Books, the library and tests" },
  { href: "/blogs", label: "Blogs", desc: "Articles about astrology" },
  { href: "/store", label: "Store", desc: "Gems, posters and accessories" },
]

/** Sized by its own width, not the window's: under /charts or /dasha it stands beside the menu and the chat. */
export default function NotFoundView() {
  const tr = useTr()
  const router = useRouter()
  // Somebody who opened the address directly has nothing to go back to.
  const back = () => (window.history.length > 1 ? router.back() : router.push("/"))
  return (
    <div data-not-found className="font-app relative isolate w-full bg-[radial-gradient(50rem_30rem_at_78%_8%,#fef3c7,transparent_70%),radial-gradient(46rem_30rem_at_0%_100%,#eef2ff,transparent_70%)] @container">
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-6 @lg:px-6 @lg:pb-20 @4xl:px-8 @4xl:pt-14">
        <div className="grid items-center gap-x-12 gap-y-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <LostPlanet className="mx-auto w-full max-w-md @lg:max-w-lg @4xl:order-2 @4xl:max-w-none" />
          <div className="mx-auto w-full max-w-xl text-center @4xl:mx-0 @4xl:text-left">
            <h1 className="text-balance text-4xl leading-tight text-stone-900 @lg:text-5xl @5xl:text-6xl">
              <span className="sr-only">404. </span>
              {tr("This page isn’t on the chart")}
            </h1>
            <p className="mx-auto mt-4 max-w-md text-pretty text-base leading-relaxed text-stone-700 @lg:text-lg @4xl:mx-0">
              {tr("We looked through all twelve houses and found nothing at this address. The page may have moved, or the link may have a typo.")}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3 @4xl:justify-start">
              <Link href="/" data-way-home className={btn("primary", "min-h-12 px-6")}><Home aria-hidden />{tr("Back to Home")}</Link>
              <button type="button" onClick={back} className={btn("plain", "group min-h-12 px-6")}><ArrowLeft aria-hidden className="transition-transform motion-safe:group-hover:-translate-x-0.5" />{tr("Go Back")}</button>
            </div>
            <FindPage />
          </div>
        </div>

        <nav aria-label={tr("Popular pages")} className="mt-6 @4xl:mt-10">
          <ul className="grid border-t border-stone-900/10 @lg:grid-cols-2 @lg:gap-x-10 @4xl:grid-cols-3">
            {PLACES.map((p) => (
              <li key={p.href} className="border-b border-stone-900/10">
                <Link href={p.href} className="group flex min-h-16 items-center gap-4 rounded-lg py-3 outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-stone-900 transition-colors group-hover:text-amber-800">{tr(p.label)}</span>
                    <span className="block text-sm text-stone-600">{tr(p.desc)}</span>
                  </span>
                  <ArrowRight aria-hidden className="size-4 shrink-0 text-stone-400 transition duration-200 group-hover:text-amber-700 motion-safe:group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-sm text-stone-600 @4xl:text-left">
            {tr("Did a link on KALYAN bring you here?")} <Link href="/contact" className={LINK}>{tr("Tell us about it")}</Link>
          </p>
        </nav>
      </div>
    </div>
  )
}
