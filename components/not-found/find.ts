import { NAV_MODULES } from "@/lib/nav/modules"
import { normalize, searchModules, type Localize } from "@/lib/nav/search"

export type Found = { href: string; label: string; desc: string }

/** Pages that aren't in the tools' menu. */
const PAGES: (Found & { words: string[] })[] = [
  { href: "/research", label: "Research", desc: "Papers, reviews and the people behind them", words: ["studies"] },
  { href: "/research/research-papers", label: "Research papers", desc: "Research", words: ["papers", "studies", "pdf"] },
  { href: "/research/aiblogs", label: "AI Blogs", desc: "Research", words: ["ai", "blog", "artificial", "intelligence"] },
  { href: "/blogs", label: "Blogs", desc: "Articles about astrology", words: ["blog", "articles", "posts"] },
  { href: "/education", label: "Education", desc: "Books, the library and tests", words: ["learn", "learning", "course"] },
  { href: "/education/library", label: "Library", desc: "Education", words: ["glossary", "terms", "dictionary", "meaning"] },
  { href: "/education/Books", label: "Books", desc: "Education", words: ["book", "read"] },
  { href: "/your-test", label: "Astro Test", desc: "Education", words: ["quiz", "exam", "test", "progress"] },
  { href: "/store", label: "Store", desc: "Gems, posters and accessories", words: ["shop", "buy", "gems", "posters", "perfume", "bracelets"] },
  { href: "/people", label: "People", desc: "Research", words: ["astrologers", "researchers", "profiles"] },
  { href: "/projects", label: "Projects", desc: "Research", words: ["project"] },
  { href: "/settings", label: "Settings", desc: "Account", words: ["account", "password", "language", "preferences"] },
  { href: "/contact", label: "Contact", desc: "Contact us", words: ["help", "support", "email"] },
  { href: "/privacy", label: "Privacy Policy", desc: "Legal", words: ["data", "cookies"] },
  { href: "/terms", label: "Terms of Service", desc: "Legal", words: ["conditions"] },
]

/** The site's pages that match, best first: named pages, then the tools as the menu's own search finds them. */
export function find(query: string, tr: Localize, limit = 6): Found[] {
  const words = normalize(query).split(" ").filter(Boolean)
  if (!words.length) return []
  const pages = PAGES.filter((p) => {
    const text = normalize(`${p.label} ${tr(p.label)} ${p.words.join(" ")}`).split(" ")
    return words.every((w) => text.some((t) => t.startsWith(w)))
  })
  const tools = searchModules(query, {}, limit, tr).filter((h) => !h.item.soon).map((h) => h.item)
  return [...pages, ...tools].slice(0, limit).map(({ href, label, desc }) => ({ href, label, desc }))
}

/** What somebody may have meant by an address that doesn't exist: "/dasha/vimshotari" → Vimshottari Dasha. */
export function guess(path: string, tr: Localize): Found | null {
  let parts: string[]
  try {
    parts = decodeURIComponent(path).split("/").filter(Boolean).slice(-3).reverse()
  } catch {
    return null // not a readable address
  }
  const known = new Set([...PAGES, ...NAV_MODULES].map((p) => p.href.toLowerCase()))
  for (const [i, part] of parts.entries()) {
    const words = normalize(part)
    if (words.length < 3) continue
    // A section that exists is offered as itself: /research/something → Research.
    const section = `/${parts.slice(i).reverse().join("/")}`.toLowerCase()
    const hit = known.has(section) ? [...PAGES, ...NAV_MODULES].find((p) => p.href.toLowerCase() === section && !("soon" in p && p.soon)) : find(words, tr, 1)[0]
    if (hit) return { href: hit.href, label: hit.label, desc: hit.desc }
  }
  return null
}
