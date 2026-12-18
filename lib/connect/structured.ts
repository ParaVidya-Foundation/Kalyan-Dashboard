import { personHref } from "@/lib/research/types"
import { SITE_URL } from "@/lib/site"
import type { Person } from "./types"

/** What search engines read about a profile everyone may see. Never anything about the person's birth. */
export const personData = (p: Person) => ({
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  mainEntity: {
    "@type": p.kind === "institution" ? "Organization" : "Person",
    name: p.name,
    url: SITE_URL + personHref(p.slug),
    ...(p.affiliation && p.kind !== "institution" ? { affiliation: { "@type": "Organization", name: p.affiliation } } : {}),
    ...(p.orcid ? { sameAs: [`https://orcid.org/${p.orcid}`] } : {}),
  },
})
