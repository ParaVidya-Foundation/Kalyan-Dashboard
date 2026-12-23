/**
 * The site has two blogs that share the editor and nothing else: the members' blog, and AI Blogs, written by a few
 * administrators (docs/ai-blogs.md). A desk says which one a page works on. Rights are decided in the database.
 */
export type DeskName = "blog" | "ai"
type Desk = { list: string; mine: string; mineLabel: string; write: string; edit: (id: string) => string; article: (slug: string) => string; api: string; crumb: string }

export const DESKS: Record<DeskName, Desk> = {
  blog: { list: "/blogs", mine: "/blogs/edit", mineLabel: "My articles", write: "/blogs/write", edit: (id) => `/blogs/edit/${id}`, article: (slug) => `/blogs/${slug}`, api: "/api/blogs", crumb: "kalyan › blogs" },
  ai: { list: "/research/aiblogs", mine: "/admin/aiblogs", mineLabel: "AI Blogs", write: "/admin/aiblogs/write", edit: (id) => `/admin/aiblogs/${id}`, article: (slug) => `/research/aiblogs/${slug}`, api: "/api/aiblogs", crumb: "kalyan › research › aiblogs" },
}
/** Names of the desk's database functions: blog_save, ai_blog_save. */
export const fnOf = (desk: DeskName, name: string) => (desk === "ai" ? `ai_blog_${name}` : `blog_${name}`)
/** Whose unsaved copies on this device (lib/blogs/recovery.ts). */
export const copiesOf = (desk: DeskName, user: string) => (desk === "ai" ? `${user}:ai` : user)
