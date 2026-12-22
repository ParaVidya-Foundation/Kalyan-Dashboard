import { AuthorRow } from "@/components/blogs/desk/forms"
import { Empty, Heading } from "@/components/research/library/kit"
import { btn, INPUT } from "@/components/research/library/styles"
import type { BlogMe, DeskAuthor } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

export default async function BlogAuthorsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q
  const q = typeof raw === "string" ? raw.trim().slice(0, 100) : ""
  const [authors, me] = await Promise.all([asUser<DeskAuthor[]>("blog_author_list", { p: { q: q || null } }), asUser<BlogMe>("blog_me")])
  return (
    <>
      <Heading title="Authors">The hundred who wrote last. Search to find anybody else with a professional profile.</Heading>
      <form action="/admin/blogs/authors" className="flex gap-2"><input name="q" type="search" key={q} defaultValue={q} maxLength={100} aria-label="Name or username" placeholder="Name or username" className={INPUT} /><button className={btn("plain")}>Search</button></form>
      {authors.length ? <ul className="space-y-3">{authors.map((a) => <AuthorRow key={a.id} author={a} me={a.id === me.id} />)}</ul> : <Empty title="No authors" />}
    </>
  )
}
