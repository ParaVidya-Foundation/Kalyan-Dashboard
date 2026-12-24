import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { LibraryDesk } from "@/components/education/library/desk"
import { Empty, Heading } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { bookConfig } from "@/lib/server/books/config"
import { getBookAccess, libraryStats, listLibrary } from "@/lib/server/books/library"
import { selectEmbedder, selectModel, selectReranker } from "@/lib/server/books/providers"

export const metadata: Metadata = { title: "Book library", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function BookLibraryPage() {
  const access = await getBookAccess().catch(() => null)
  if (!access) notFound()
  if (access.needsMfa)
    return (
      <div className={MAIN}>
        <Empty title="Two-step sign-in needed">
          <p>The book library opens only after you confirm a code from your authenticator app.</p>
          <Link href="/account/security?next=/admin/books" className={btn("primary", "mt-5")}>Confirm or set up</Link>
        </Empty>
      </div>
    )
  const [books, stats] = await Promise.all([listLibrary(), libraryStats()])
  // Only names of models and whether each is ready. Never a key or an address.
  const { llm, embed, rerank } = bookConfig()
  const services = [
    { name: "Answers", model: llm.model, provider: llm.provider, ready: !!selectModel() },
    { name: "Search by meaning", model: embed.model, provider: embed.provider, ready: !!selectEmbedder() },
    { name: "Reranking", model: rerank.model, provider: rerank.provider, ready: !!selectReranker() },
  ]
  return (
    <div className={MAIN}>
      <Heading title="Book library" action={<div className="flex flex-wrap gap-2"><Link href="/admin/scripture" className={btn("plain")}>Scriptures</Link><Link href="/education/chat" className={btn("plain")}>Ask the books</Link></div>}>
        The books behind Ask the Books. Their files are never published: only passages quoted in answers can be seen.
      </Heading>
      <LibraryDesk initial={{ books, stats }} services={services} />
    </div>
  )
}
