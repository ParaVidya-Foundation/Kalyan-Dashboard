import type { Metadata } from "next"
import { ENTRIES, entryBySlug, stripLinks } from "@/lib/library"
import { EntryPage } from "@/components/education/library/entry-page"

type Props = { params: Promise<{ slug: string }> }

/** Entries written in the repository are built ahead; entries added by editors render on demand. */
export const dynamicParams = true
export function generateStaticParams() {
  return ENTRIES.map((e) => ({ slug: e.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const e = entryBySlug(slug)
  if (!e) return { title: "Vedic Astrology Library" }
  return {
    title: `${e.term}${e.english ? ` (${e.english})` : ""} | Vedic Astrology Library`,
    description: stripLinks(e.short),
    alternates: { canonical: `/education/library/${e.slug}` },
  }
}

export default async function Page({ params }: Props) {
  const { slug } = await params
  return <EntryPage slug={slug} />
}
