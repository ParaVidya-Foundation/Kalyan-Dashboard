import Link from "next/link"
import { Empty, Section } from "@/components/research/library/kit"
import { PaperCard } from "@/components/research/library/paper-card"
import { LINK } from "@/components/research/library/styles"
import { ClearHistory } from "@/components/research/my/overview"
import type { PaperCard as Card } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function LibraryPage() {
  const { bookmarks, history } = await asUser<{ bookmarks: Card[]; history: (Card & { page: number; readAt: string })[] }>("research_shelf")
  return (
    <>
      <Section title="Saved papers">
        {bookmarks.length ? <ul className="grid gap-4 md:grid-cols-2">{bookmarks.map((p) => <li key={p.id}><PaperCard paper={p} /></li>)}</ul> : <Empty title="No saved papers">Use Save on any <Link href="/research/research-papers" className={LINK}>research paper</Link> to find it here again.</Empty>}
      </Section>
      <Section title="Reading history" action={history.length > 0 && <ClearHistory />}>
        {history.length ? <ul className="grid gap-4 md:grid-cols-2">{history.map((p) => <li key={p.id}><PaperCard paper={p} page={p.page} /></li>)}</ul> : <p className="text-sm text-stone-600">Papers you open appear here, with the page you stopped at. Only you can see this.</p>}
      </Section>
    </>
  )
}
