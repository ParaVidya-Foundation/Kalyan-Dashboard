type HeaderReader = { get(name: string): string | null }

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
// Loose IPv6 shape (hex groups, ::, optional embedded IPv4). Rejects anything else, which is
// what matters here: the value is only forwarded as a rate-limit key, never parsed further.
const IPV6 = /^(?=.*:)[0-9a-fA-F:]{2,39}(?:\d{1,3}(?:\.\d{1,3}){3})?$/

export function isIpAddress(value: string): boolean {
  return IPV4.test(value) || (value.length <= 45 && IPV6.test(value) && (value.match(/::/g) ?? []).length <= 1)
}

/**
 * The visitor's IP address, forwarded to Supabase Auth (`Sb-Forwarded-For`) so its per-IP rate
 * limits apply to each visitor instead of to our server's shared IP.
 *
 * On Vercel, `x-real-ip` and the first `x-forwarded-for` entry are set by Vercel's edge and
 * cannot be forged by the client. Behind another proxy, make sure it overwrites these headers.
 * Returns null when no valid IP is present (Auth then falls back to the connecting IP).
 * Dependency-free so it also runs in the Edge middleware.
 */
export function clientIpFrom(headers: HeaderReader): string | null {
  const candidates = [headers.get("x-real-ip"), headers.get("x-forwarded-for")?.split(",")[0]]
  for (const raw of candidates) {
    const ip = raw?.trim()
    if (ip && isIpAddress(ip)) return ip
  }
  return null
}
