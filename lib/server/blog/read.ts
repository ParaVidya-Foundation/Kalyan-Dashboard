import "server-only"
import { unstable_cache } from "next/cache"
import type { Card, Facets, Listing, Published } from "@/lib/blogs/types"
import { asServer } from "../research/db"

/**
 * Published articles, for everybody. The functions behind these give every reader the same answer and know
 * nothing about who is asking, so the answers are cached; everything about a person goes through `asUser` and
 * never comes here. A change to anything public clears the tag (lib/blogs/actions.ts); the time limit covers what
 * happens by itself: a planned article whose date comes, a changed name, a suspended account.
 * A failed answer is thrown and never cached.
 */
export const BLOGS = "blogs"
/** AI Blogs, apart from the others: administrators' articles at /research/aiblogs. */
export const AI_BLOGS = "ai-blogs"
export const aiArticles = unstable_cache(() => asServer<Card[]>("ai_blog_list"), ["ai-blog-list"], { tags: [AI_BLOGS], revalidate: 60 })
export const aiArticle = unstable_cache((slug: string) => asServer<Published | { moved: string } | null>("ai_blog_article", { p_slug: slug }), ["ai-blog-article"], { tags: [AI_BLOGS], revalidate: 300 })

export type Query = { q?: string; category?: string; tag?: string; author?: string; own?: string; featured?: "1"; sort?: "new" | "popular" | "relevance"; page?: number; size?: number }

const list = (p: Query) => asServer<Listing>("blog_list", { p })
const cachedList = unstable_cache(list, ["blog-list"], { tags: [BLOGS], revalidate: 60 })
/** Searches aren't cached: there is no end to what people type. `own` shows a private author their own articles. */
export const listArticles = (p: Query): Promise<Listing> => (p.q || p.own ? list(p) : cachedList(p))
export const blogFacets = unstable_cache(() => asServer<Facets>("blog_facets"), ["blog-facets"], { tags: [BLOGS], revalidate: 60 })
export const publishedArticle = unstable_cache((slug: string) => asServer<Published | { moved: string } | null>("blog_article", { p_slug: slug }), ["blog-article"], { tags: [BLOGS], revalidate: 300 })

/** An author's articles for their profile. Null while the database has no blog yet, so profiles never break over it. */
export const articlesBy = (author: string, own?: string): Promise<Card[] | null> => listArticles({ author, own, size: 24 }).then((r) => r.items, () => null)
