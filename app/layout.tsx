import type React from "react"
import type { Metadata, Viewport } from "next"
import { Playfair_Display } from "next/font/google"
import { Poppins } from "next/font/google"
import "./globals.css"

import { Footer } from "@/components/layout/footer"
import Header from "@/components/layout/header"
import StructuredData from "@/components/seo/structured-data"
import { Providers } from "@/components/providers"
import { SITE_URL as siteUrl } from "@/lib/site"
import { ToolShellGate } from "@/components/layout/tool-shell"

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
  adjustFontFallback: true,
  fallback: ["serif"],
})

const poppins = Poppins({
  subsets: ["latin"],
  variable: "--font-poppins",
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  preload: false,
  adjustFontFallback: true,
  fallback: ["system-ui", "arial"],
})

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
    <html lang="en" className={`${playfairDisplay.variable} ${poppins.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-gray-50 flex flex-col">
        <Providers>
          <StructuredData />
          <Header />
          <main className="flex-1">
            <ToolShellGate>{children}</ToolShellGate>
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
