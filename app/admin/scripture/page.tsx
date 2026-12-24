import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty, Heading } from "@/components/research/library/kit"
import { btn, MAIN } from "@/components/research/library/styles"
import { ScriptureDesk } from "@/components/scripture/desk"
import { getBookAccess } from "@/lib/server/books/library"
import { selectEmbedder, selectModel } from "@/lib/server/books/providers"
import { readCatalogue } from "@/lib/server/scripture/store"

export const metadata: Metadata = { title: "Scriptures", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function AdminScripturePage() {
  const access = await getBookAccess().catch(() => null)
  if (!access) notFound()
  if (access.needsMfa)
    return (
      <div className={MAIN}>
        <Empty title="Two-step sign-in needed">
          <p>This page opens only after you confirm a code from your authenticator app.</p>
          <Link href="/account/security?next=/admin/scripture" className={btn("primary", "mt-5")}>Confirm or set up</Link>
        </Empty>
      </div>
    )
  return (
    <div className={MAIN}>
      <Heading title="Scriptures" action={<Link href="/education/Books" className={btn("plain")}>Open the book list</Link>}>
        The texts behind the scripture chats: who wrote them, whether they may be shown, and how they were loaded.
      </Heading>
      <ScriptureDesk initial={await readCatalogue(true)} ai={{ answers: !!selectModel(), meaning: !!selectEmbedder() }} />
    </div>
  )
}
