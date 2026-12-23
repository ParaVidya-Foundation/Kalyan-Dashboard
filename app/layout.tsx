import type React from "react"
import type { Metadata, Viewport } from "next"
import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/playfair-display/wght.css"
import "@fontsource-variable/lora/wght.css"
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
import { LOOK_BOOT_SCRIPT } from "@/lib/account/appearance"
import { SITE_URL as siteUrl } from "@/lib/site"
import { Tracking } from "@/components/tracking/tracking"
import { AccountShellGate } from "@/components/layout/account-shell"
import { RouterPulse } from "@/components/layout/router-pulse"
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
  // No canonical here: pages without their own would all point at the homepage.
  openGraph: {
    type: "website",
    siteName: "Kalyan",
    title: "Kalyan - Professional Vedic Astrology",
    description:
      "Generate accurate Kundli charts with detailed predictions and astrological analysis. AI-enabled Vedic astrology platform.",
    images: [
      {
        url: "/og/kundli.png",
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
    images: ["/og/kundli.png"],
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
    // The codes come from Search Console and Meta's domain settings (docs/integrations.md).
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    ...(process.env.META_DOMAIN_VERIFICATION && { other: { "facebook-domain-verification": process.env.META_DOMAIN_VERIFICATION } }),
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,100..900;1,100..900&family=IBM+Plex+Mono:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;1,100;1,200;1,300;1,400;1,500;1,600;1,700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: LOCALE_BOOT_SCRIPT + LOOK_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-gray-50 flex flex-col">
        <Providers>
          <StructuredData />
          <RouterPulse />
          <HideOnWelcome><Header /></HideOnWelcome>
          <main className="flex-1">
            <ToolShellGate><AccountShellGate>{children}</AccountShellGate></ToolShellGate>
          </main>
          <HideOnWelcome><Footer /></HideOnWelcome>
          <Tracking />
        </Providers>
      </body>
    </html>
  )
}
