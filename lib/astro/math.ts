export const DEG = Math.PI / 180

/** Normalise an angle to [0, 360). */
export function norm360(x: number): number {
  const r = x % 360
  return r < 0 ? r + 360 : r
}

/** Signed smallest difference a - b in (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  let d = norm360(a - b)
  if (d > 180) d -= 360
  return d
}

export function signOf(lon: number): number {
  return Math.floor(norm360(lon) / 30) % 12
}

export function degInSign(lon: number): number {
  return norm360(lon) % 30
}

/** 1-based house number of `sign` counted from `fromSign` (whole-sign). */
export function houseFrom(fromSign: number, sign: number): number {
  return ((sign - fromSign + 12) % 12) + 1
}

/** Format decimal degrees as D°MM'SS". */
export function formatDms(value: number, withSeconds = true): string {
  const sign = value < 0 ? "-" : ""
  let v = Math.abs(value)
  let d = Math.floor(v)
  v = (v - d) * 60
  let m = Math.floor(v)
  let s = Math.round((v - m) * 60)
  if (s === 60) {
    s = 0
    m += 1
  }
  if (m === 60) {
    m = 0
    d += 1
  }
  const mm = String(m).padStart(2, "0")
  const ss = String(s).padStart(2, "0")
  return withSeconds ? `${sign}${d}°${mm}'${ss}"` : `${sign}${d}°${mm}'`
}
