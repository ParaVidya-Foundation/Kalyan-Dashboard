/**
 * Divisional charts (vargas) per Brihat Parashara Hora Shastra.
 * Each function maps a sidereal longitude to a sign index (0 = Aries).
 */
import { norm360 } from "./math"

export const VARGA_DIVISIONS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60] as const
export type VargaDivision = (typeof VARGA_DIVISIONS)[number]

export const VARGA_NAMES: Record<VargaDivision, { name: string; signifies: string }> = {
  1: { name: "Rashi", signifies: "Body, overall life" },
  2: { name: "Hora", signifies: "Wealth" },
  3: { name: "Drekkana", signifies: "Siblings, courage" },
  4: { name: "Chaturthamsa", signifies: "Property, fortune" },
  7: { name: "Saptamsa", signifies: "Children, progeny" },
  9: { name: "Navamsa", signifies: "Spouse, dharma" },
  10: { name: "Dashamsa", signifies: "Career, status" },
  12: { name: "Dwadashamsa", signifies: "Parents" },
  16: { name: "Shodashamsa", signifies: "Vehicles, comforts" },
  20: { name: "Vimshamsa", signifies: "Spiritual practice" },
  24: { name: "Chaturvimshamsa", signifies: "Education, learning" },
  27: { name: "Saptavimshamsa", signifies: "Strength, weakness" },
  30: { name: "Trimshamsa", signifies: "Misfortunes, health" },
  40: { name: "Khavedamsa", signifies: "Maternal legacy" },
  45: { name: "Akshavedamsa", signifies: "Paternal legacy, character" },
  60: { name: "Shashtiamsa", signifies: "Past karma, all matters" },
}

const MODALITY_START = {
  // movable, fixed, dual → starting sign
  16: [0, 4, 8],
  20: [0, 8, 4],
  45: [0, 4, 8],
} as const

function part(deg: number, division: number): number {
  return Math.min(division - 1, Math.floor((deg * division) / 30 + 1e-9))
}

export function vargaSign(longitude: number, division: VargaDivision): number {
  const lon = norm360(longitude)
  const sign = Math.floor(lon / 30) % 12
  const deg = lon - sign * 30
  const odd = sign % 2 === 0
  const modality = sign % 3 // 0 movable, 1 fixed, 2 dual
  const p = part(deg, division)

  switch (division) {
    case 1:
      return sign
    case 2:
      // Parashari hora: odd signs Sun(Leo) then Moon(Cancer); even signs reversed.
      return deg < 15 === odd ? 4 : 3
    case 3:
      return (sign + p * 4) % 12
    case 4:
      return (sign + p * 3) % 12
    case 7:
      return ((odd ? sign : sign + 6) + p) % 12
    case 9:
      return (sign * 9 + p) % 12
    case 10:
      return ((odd ? sign : sign + 8) + p) % 12
    case 12:
      return (sign + p) % 12
    case 16:
    case 20:
    case 45:
      return (MODALITY_START[division][modality] + p) % 12
    case 24:
      return ((odd ? 4 : 3) + p) % 12
    case 27:
      return (sign * 27 + p) % 12
    case 30:
      return trimshamsa(deg, odd)
    case 40:
      return ((odd ? 0 : 6) + p) % 12
    case 60:
      return (sign + p) % 12
  }
}

function trimshamsa(deg: number, odd: boolean): number {
  if (odd) {
    if (deg < 5) return 0 // Aries (Mars)
    if (deg < 10) return 10 // Aquarius (Saturn)
    if (deg < 18) return 8 // Sagittarius (Jupiter)
    if (deg < 25) return 2 // Gemini (Mercury)
    return 6 // Libra (Venus)
  }
  if (deg < 5) return 1 // Taurus (Venus)
  if (deg < 12) return 5 // Virgo (Mercury)
  if (deg < 20) return 11 // Pisces (Jupiter)
  if (deg < 25) return 9 // Capricorn (Saturn)
  return 7 // Scorpio (Mars)
}
