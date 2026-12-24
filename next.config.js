/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs")
const path = require("path")

// pnpm links packages into node_modules. Vercel refuses a function whose files are listed through such
// a link, so the PDF reader's files are listed by the folder they are really in.
const PDFJS = `./${path.relative(__dirname, fs.realpathSync(path.join(__dirname, "node_modules/pdfjs-dist"))).replaceAll("\\", "/")}`

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Optional separate build folder (e.g. NEXT_DIST_DIR=.next-verify) so a verification build
  // does not overwrite the .next that a running `next start` is serving.
  // This folder is the project root, whatever lockfiles exist in parent folders.
  outputFileTracingRoot: path.join(__dirname),
  // `pnpm dev` keeps its files in .next-dev for the same reason.
  distDir: process.env.NEXT_DIST_DIR || (process.env.NODE_ENV === "development" ? ".next-dev" : ".next"),
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,

  // Loaded with fs at runtime (GeoNames city database); keep it out of the webpack bundle.
  serverExternalPackages: ["all-the-cities", "pdfjs-dist", "@napi-rs/canvas"],
  // Read by path when a research paper is processed, so Next.js can't see that they are needed.
  outputFileTracingIncludes: {
    "/api/research/versions/[id]": [`${PDFJS}/{cmaps,standard_fonts,wasm}/**`, `${PDFJS}/legacy/build/pdf.worker.mjs`],
  },

  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
    // `pnpm demo` type-checks with its own file, so that its build folder never enters tsconfig.json.
    tsconfigPath: process.env.NEXT_TSCONFIG || "tsconfig.json",
  },

  images: {
    formats: ["image/avif", "image/webp"],
    unoptimized: false,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 365,
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.pixabay.com" },
      { protocol: "https", hostname: "images.pexels.com" },
    ],
  },

  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error", "warn"],
          }
        : false,
  },

  // Security and performance headers
  async headers() {
    const securityHeaders = [
      {
        key: 'X-DNS-Prefetch-Control',
        value: 'on'
      },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload'
      },
      {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN'
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff'
      },
      {
        // The old browser filter could itself be abused; the CSP below replaces it.
        key: 'X-XSS-Protection',
        value: '0'
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin'
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()'
      },
      {
        key: 'Cross-Origin-Opener-Policy',
        value: 'same-origin'
      },
      {
        key: 'Cross-Origin-Resource-Policy',
        value: 'same-origin'
      },
    ]

    // Content Security Policy
    const isProd = process.env.NODE_ENV === "production"

    // Google and Meta are let in only when their ids are set (docs/integrations.md).
    const google = process.env.NEXT_PUBLIC_GA_ID || process.env.NEXT_PUBLIC_GTM_ID
    const meta = process.env.NEXT_PUBLIC_META_PIXEL_ID
    const measuring = {
      script: [google && "https://www.googletagmanager.com", meta && "https://connect.facebook.net"],
      connect: [google && "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com", meta && "https://www.facebook.com https://connect.facebook.net"],
    }
    const scriptSrc = ["script-src 'self' 'unsafe-inline'", ...(isProd ? [] : ["'unsafe-eval'"]), "https://challenges.cloudflare.com", ...measuring.script.filter(Boolean)].join(" ")

    // The browser talks to this site only, unless a calculation service is moved elsewhere.
    const services = ["CHART", "PLACES", "MATCHING", "PREDICTIVE"]
      .map((name) => process.env[`NEXT_PUBLIC_${name}_SERVICE_URL`])
      .filter((url) => url && URL.canParse(url))
      .map((url) => new URL(url).origin)
    const connectSrc = ["connect-src 'self'", "https://challenges.cloudflare.com", ...measuring.connect.filter(Boolean), ...new Set(services), ...(isProd ? [] : ["ws:"])].join(" ")

    const ContentSecurityPolicy = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      connectSrc,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      `form-action 'self' https://formspree.io${meta ? " https://www.facebook.com" : ""}`,
      // Cloudflare Turnstile (optional bot check on the auth forms) renders in an iframe.
      "frame-src 'self' https://challenges.cloudflare.com",
      "object-src 'none'",
      "upgrade-insecure-requests",
    ].join('; ')

    return [
      {
        source: '/(.*)',
        headers: [
          ...securityHeaders,
          {
            key: 'Content-Security-Policy',
            value: ContentSecurityPolicy
          },
        ],
      },
      // Static assets caching
      {
        source: "/_next/static/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000, s-maxage=2592000" },
        ],
      },
      {
        source: "/(.*).(woff|woff2|woff2)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // With the dot: "/blogs/learning-css" is a page, and must not be kept for a year.
        source: "/:all*.(svg|jpg|jpeg|png|gif|webp|ico|avif)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/:all*.(css|js)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ]
  },

  // Redirects for SEO
  async redirects() {
    return [
      // The perfume store moved to its own site.
      { source: "/store/perfume", destination: "https://anandrasa.com", permanent: true },
      { source: "/store/perfume/:path*", destination: "https://anandrasa.com", permanent: true },
      // Each scripture is asked from the book list now.
      { source: "/scripture/:work/:chapter(\\d+)", destination: "/education/scriptures/:work/:chapter", permanent: false },
      { source: "/scripture", destination: "/education/Books", permanent: false },
      { source: "/scripture/library", destination: "/education/Books", permanent: false },
      // The stages of the learning path moved out of the public test pages. Topic is the open quiz.
      { source: "/education/test/Roadmap/:stage((?!Topic$)[^/]+)", destination: "/your-test/:stage", permanent: true },
      // Everyone has one profile now (docs/connect.md).
      // A profile's address is the username alone; /people is the search.
      { source: "/people/:slug", destination: "/:slug", permanent: true },
      { source: "/people/:slug/network", destination: "/:slug/network", permanent: true },
      { source: "/research/researchers/:slug", destination: "/:slug", permanent: true },
      { source: "/research/researchers", destination: "/people", permanent: true },
      { source: "/research/my/profile", destination: "/account/professional", permanent: false },
    ]
  },
}

let config = nextConfig

// Bundle analyzer
if (process.env.ANALYZE === "true") {
  try {
    const withBundleAnalyzer = require("@next/bundle-analyzer")({ enabled: true })
    config = withBundleAnalyzer(nextConfig)
  } catch (e) {
    // analyzer not installed; skip
  }
}

module.exports = config
