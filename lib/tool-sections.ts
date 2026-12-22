/** URL sections that render inside the tool shell (sidebar + chatbot). */
export const TOOL_SECTIONS = ["/dashboard", "/charts", "/dasha", "/calculations", "/ai", "/advanced", "/panchang", "/muhurta", "/numerology"] as const

export function isToolPath(pathname: string): boolean {
  return TOOL_SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`))
}
