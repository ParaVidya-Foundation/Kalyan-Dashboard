import { cache } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Unavailable, When } from "@/components/research/library/kit"
import { Markdown } from "@/components/research/library/markdown"
import { ReportButton } from "@/components/research/library/paper-actions"
import { LINK, MAIN } from "@/components/research/library/styles"
import { personHref, type Post } from "@/lib/research/types"
import { getMe, tryUser } from "@/lib/server/research/db"

type Props = { params: Promise<{ slug: string }> }
export const dynamic = "force-dynamic"
const load = cache((slug: string) => (/^[a-z0-9-]{1,120}$/.test(slug) ? tryUser<Post | null>("research_post", { p_slug: slug }) : null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = await load(slug)
  return p ? { title: p.title, description: p.summary, authors: [{ name: p.author.name }], alternates: { canonical: `/research/posts/${slug}` } } : { title: "Article", robots: { index: false } }
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params
  const [p, me] = await Promise.all([load(slug), getMe()])
  if (!p) {
    if (await tryUser("research_facets")) notFound()
    return <div className={MAIN}><Unavailable /></div>
  }
  return (
    <div className={MAIN}>
      <article className="mx-auto max-w-2xl">
        <h1 className="text-balance font-playfair text-3xl font-semibold leading-tight text-stone-900 sm:text-5xl">{p.title}</h1>
        <p className="mt-4 text-stone-700">{p.author.slug ? <Link href={personHref(p.author.slug)} className={LINK}>{p.author.name}</Link> : p.author.name}, <When at={p.publishedAt} /></p>
        <p className="mt-6 text-lg leading-relaxed text-stone-700">{p.summary}</p>
        <div className="mt-8"><Markdown>{p.body}</Markdown></div>
        <div className="mt-10 border-t border-stone-200 pt-4"><ReportButton type="post" id={p.id} signedIn={!!me} /></div>
      </article>
    </div>
  )
}
