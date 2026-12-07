import { SITE_URL } from "@/lib/site"

/**
 * Site-wide JSON-LD (Organization + WebSite with search action), rendered on the
 * server. next-seo's JSON-LD components rely on next/head, which the App Router
 * does not support, so the markup is emitted directly.
 */
export default function StructuredData({ nonce }: { nonce?: string }) {
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Kalyan",
        url: SITE_URL,
        logo: `${SITE_URL}/Logo/Logo.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: "Kalyan - Professional Vedic Astrology",
        description: "Generate accurate Kundli charts with detailed predictions and astrological analysis.",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  }
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      // JSON.stringify output cannot break out of the script element once "<" is escaped.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }}
    />
  )
}
