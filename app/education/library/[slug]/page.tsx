import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ENTRIES, stripLinks } from "@/lib/library"
import { EntryPage } from "@/components/education/library/entry-page"
import { pageMetadata } from "@/lib/seo"
import { publishedEntry } from "@/lib/server/library"

type Props = { params: Promise<{ slug: string }> }

/** Entries written in the repository are built ahead; entries added by editors render on demand. */
export const dynamicParams = true
export const revalidate = 300
export function generateStaticParams() {
  return ENTRIES.map((e) => ({ slug: e.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await publishedEntry((await params).slug)
  if (!e) return { title: "Page not found", robots: { index: false, follow: false } }
  return pageMetadata({
    title: `${e.term}${e.english ? ` (${e.english})` : ""} | Vedic Astrology Library`,
    description: stripLinks(e.short),
    path: `/education/library/${e.slug}`,
    image: "education",
    type: "article",
  })
}

export default async function Page({ params }: Props) {
  const entry = await publishedEntry((await params).slug)
  if (!entry) notFound()
  return <EntryPage entry={entry} />
}
