/** URL sections that render inside the tool shell (sidebar + chatbot). */
export const TOOL_SECTIONS = ["/dashboard", "/charts", "/dasha", "/calculations", "/ai", "/advanced", "/panchang", "/muhurta", "/numerology", "/birth-time-rectification"] as const

/** What Next.js calls the page it shows for an address that no route matches (useSelectedLayoutSegment). */
export const NO_PAGE = "/_not-found"

export function isToolPath(pathname: string): boolean {
  return TOOL_SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`))
}
