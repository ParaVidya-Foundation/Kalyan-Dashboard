/**
 * The app's web fonts, served from our own npm packages (@font-face rules are imported in
 * app/layout.tsx; families and classes are defined in app/globals.css).
 *
 * Not `next/font/google`: that downloads from Google at build time, and Google sometimes answers
 * with font URLs it cannot parse, which made production builds fail at random.
 * Browsers only download a font when a page uses it.
 */
export const playfair = { className: "font-playfair" }
export const poppins = { className: "font-poppins" }
export const inter = { className: "font-inter" }
