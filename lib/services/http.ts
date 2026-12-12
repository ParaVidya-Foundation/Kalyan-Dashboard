/**
 * Shared HTTP plumbing for the browser-side service clients.
 *
 * Each domain (chart, places, matching, predictive) has its own client and base URL.
 * Today every base URL is empty, so requests go to this app's own `/api/*` routes.
 * When a domain moves to its own service, set its NEXT_PUBLIC_*_SERVICE_URL and the
 * client sends the same request to that origin; callers do not change.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

/** Base URLs per service. Next.js inlines NEXT_PUBLIC_* values only when written out literally. */
export const SERVICE_BASE_URLS = {
  chart: process.env.NEXT_PUBLIC_CHART_SERVICE_URL ?? "",
  places: process.env.NEXT_PUBLIC_PLACES_SERVICE_URL ?? "",
  matching: process.env.NEXT_PUBLIC_MATCHING_SERVICE_URL ?? "",
  predictive: process.env.NEXT_PUBLIC_PREDICTIVE_SERVICE_URL ?? "",
} as const

export type ServiceName = keyof typeof SERVICE_BASE_URLS

export function serviceUrl(service: ServiceName, path: string): string {
  return SERVICE_BASE_URLS[service].replace(/\/+$/, "") + path
}

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Request failed (${res.status})`, res.status)
  return data as T
}

export function postJson<T>(service: ServiceName, path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(serviceUrl(service, path), { method: "POST", body: JSON.stringify(body), signal })
}
