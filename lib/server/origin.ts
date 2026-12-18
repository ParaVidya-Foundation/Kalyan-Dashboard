import "server-only"

/** Route Handlers don't get the Origin check Server Actions have, so refuse other sites' requests here. */
export function fromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin")
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  try {
    return !!origin && new URL(origin).host === host
  } catch {
    return false
  }
}
