import { Empty, Heading } from "@/components/research/library/kit"
import { PostDecision } from "@/components/research/desk/lists"
import { can, type DeskPost } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

export default async function DeskArticlesPage() {
  const [posts, me] = await Promise.all([asUser<DeskPost[]>("research_post_desk"), getMe()])
  return (
    <>
      <Heading title="Articles">Shorter pieces by researchers. An administrator publishes them.</Heading>
      {posts.length ? <ul className="space-y-4">{posts.map((p) => <li key={p.id}><PostDecision post={p} canPublish={can(me, "research.publish")} canEdit={can(me, "research.edit")} /></li>)}</ul> : <Empty title="No articles yet" />}
    </>
  )
}
