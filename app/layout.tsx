import type React from "react"
import type { Metadata, Viewport } from "next"
import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/playfair-display/wght.css"
import "@fontsource/poppins/300.css"
import "@fontsource/poppins/400.css"
import "@fontsource/poppins/500.css"
import "@fontsource/poppins/600.css"
import "@fontsource/poppins/700.css"
import "@fontsource-variable/noto-sans-devanagari/wght.css"
import "@fontsource-variable/noto-sans-bengali/wght.css"
import "@fontsource-variable/noto-sans-telugu/wght.css"
import "@fontsource-variable/noto-sans-tamil/wght.css"
import "./globals.css"

import { Footer } from "@/components/layout/footer"
import { HideOnWelcome } from "@/components/layout/hide-on"
import Header from "@/components/layout/header"
import StructuredData from "@/components/seo/structured-data"
import { Providers } from "@/components/providers"
import { LOCALE_BOOT_SCRIPT } from "@/lib/i18n/config"
import { SITE_URL as siteUrl } from "@/lib/site"
import { ToolShellGate } from "@/components/layout/tool-shell-gate"

export const viewport: Viewport = {
  themeColor: "#ffffff",
}


export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Kalyan - Professional Vedic Astrology",
    template: "%s | Kalyan",
  },
  description:
    "Generate accurate Kundli charts with detailed predictions and astrological analysis. AI-enabled Vedic astrology platform for precise birth charts, matchmaking, and spiritual insights.",
  keywords: [
    "vedic astrology",
    "kundli",
    "birth chart",
    "horoscope",
    "astrology calculator",
    "matchmaking",
    "dasha predictions",
    "astrological analysis",
  ],
  authors: [{ name: "Kalyan" }],
  creator: "Kalyan",
  publisher: "Kalyan",
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "Kalyan",
    title: "Kalyan - Professional Vedic Astrology",
    description:
      "Generate accurate Kundli charts with detailed predictions and astrological analysis. AI-enabled Vedic astrology platform.",
    images: [
      {
        url: "/placeholder.jpg",
        width: 1200,
        height: 630,
        alt: "Kalyan - Professional Vedic Astrology",
      },
    ],
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    creator: "@kalyan",
    site: "@kalyan",
    title: "Kalyan - Professional Vedic Astrology",
    description: "Generate accurate Kundli charts with detailed predictions and astrological analysis.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    // Add your verification codes here when available
    // google: "your-google-verification-code",
    // yandex: "your-yandex-verification-code",
  },
}


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-gray-50 flex flex-col">
        <Providers>
          <StructuredData />
          <HideOnWelcome><Header /></HideOnWelcome>
          <main className="flex-1">
            <ToolShellGate>{children}</ToolShellGate>
          </main>
          <HideOnWelcome><Footer /></HideOnWelcome>
        </Providers>
      </body>
    </html>
  )
}
