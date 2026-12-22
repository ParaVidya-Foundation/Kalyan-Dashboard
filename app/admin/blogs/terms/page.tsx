import { Terms } from "@/components/blogs/desk/forms"
import { Heading } from "@/components/research/library/kit"
import type { DeskTerms } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

export default async function BlogTermsPage() {
  return <><Heading title="Categories and tags" /><Terms terms={await asUser<DeskTerms>("blog_terms")} /></>
}
