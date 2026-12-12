"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Calendar, ChevronDown, Clock, MapPin, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { usePreferences } from "@/components/auth/auth-provider"
import { PlaceSearch } from "@/components/astro/place-search"
import { astroAPI } from "@/lib/api"
import type { AyanamsaId } from "@/lib/astro/ayanamsa"
import { DASHA_YEARS, type DashaYearId } from "@/lib/astro/dasha"
import type { NodeType } from "@/lib/astro/ephemeris"
import type { BirthInput, BirthPlace } from "@/lib/astro/types"
import { isValidTimeZone } from "@/lib/astro/time"
import { useKundliStore } from "@/lib/store"

type Gender = BirthInput["gender"]

interface FormErrors {
  name?: string
  date?: string
  time?: string
  place?: string
}

export function KundliForm({ title = "Generate Your Kundli", isFirstTime = false }) {
  const router = useRouter()
  const { setCurrentKundli, setLoading, isLoading } = useKundliStore()

  const [name, setName] = useState("")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [gender, setGender] = useState<Gender>("male")
  const [place, setPlace] = useState<BirthPlace | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  // Null until the user picks one here; the defaults come from their settings.
  const prefs = usePreferences()
  const [ayanamsaChoice, setAyanamsa] = useState<AyanamsaId | null>(null)
  const [nodeChoice, setNodeType] = useState<NodeType | null>(null)
  const [dashaYearChoice, setDashaYear] = useState<DashaYearId | null>(null)
  const ayanamsa = ayanamsaChoice ?? prefs.ayanamsa
  const nodeType = nodeChoice ?? prefs.nodeType
  const dashaYear = dashaYearChoice ?? prefs.dashaYear
  const [manual, setManual] = useState({ lat: "", lon: "", tz: "" })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)

  const resolvePlace = (): BirthPlace | null => {
    if (place) return place
    const lat = Number(manual.lat)
    const lon = Number(manual.lon)
    if (manual.lat && manual.lon && manual.tz && Number.isFinite(lat) && Number.isFinite(lon) && isValidTimeZone(manual.tz)) {
      return { name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, latitude: lat, longitude: lon, timezone: manual.tz }
    }
    return null
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const p = resolvePlace()
    const next: FormErrors = {}
    if (!name.trim()) next.name = "Full name is required"
    if (!date) next.date = "Date of birth is required"
    if (!time) next.time = "Time of birth is required"
    if (!p) next.place = "Choose a place from the list, or enter latitude, longitude and time zone under Advanced"
    setErrors(next)
    if (Object.keys(next).length || !p) return

    setLoading(true)
    setSubmitError(null)
    try {
      const chart = await astroAPI.generateChart({ name: name.trim(), gender, date, time, place: p }, { ayanamsa, nodeType, dashaYear })
      setCurrentKundli(chart)
      router.push("/dashboard")
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to generate Kundli")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-xl font-semibold">{title}</CardTitle>
        {isFirstTime && <p className="text-sm text-muted-foreground">Welcome! Let&apos;s create your first Kundli</p>}
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="name" className="flex items-center gap-2">
              <User className="h-4 w-4" /> Full Name
            </Label>
            <Input id="name" placeholder="Enter your full name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            {errors.name && <p className="text-sm text-red-500">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="dob" className="flex items-center gap-2">
                <Calendar className="h-4 w-4" /> Date of Birth
              </Label>
              <Input id="dob" type="date" min="1800-01-01" max="2200-12-31" value={date} onChange={(e) => setDate(e.target.value)} />
              {errors.date && <p className="text-sm text-red-500">{errors.date}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="tob" className="flex items-center gap-2">
                <Clock className="h-4 w-4" /> Time of Birth
              </Label>
              <Input id="tob" type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} />
              {errors.time && <p className="text-sm text-red-500">{errors.time}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pob" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" /> Place of Birth
            </Label>
            <PlaceSearch id="pob" value={place} onChange={setPlace} />
            {place && (
              <p className="text-xs text-gray-500">
                {place.latitude.toFixed(4)}°, {place.longitude.toFixed(4)}° · {place.timezone}
              </p>
            )}
            {errors.place && <p className="text-sm text-red-500">{errors.place}</p>}
          </div>

          <div className="space-y-2">
            <Label>Gender</Label>
            <div className="flex gap-4 text-sm">
              {(["male", "female", "other"] as Gender[]).map((g) => (
                <label key={g} className="flex items-center gap-2 capitalize">
                  <input type="radio" name="gender" value={g} checked={gender === g} onChange={() => setGender(g)} /> {g}
                </label>
              ))}
            </div>
          </div>

          <button type="button" onClick={() => setShowAdvanced((s) => !s)} className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
            <ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`} /> Advanced
          </button>
          {showAdvanced && (
            <div className="space-y-3 rounded-md border border-gray-100 bg-gray-50/60 p-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-gray-600">Ayanamsa</span>
                  <select className="w-full rounded border bg-white p-2" value={ayanamsa} onChange={(e) => setAyanamsa(e.target.value as AyanamsaId)}>
                    <option value="lahiri">Lahiri (Chitrapaksha)</option>
                    <option value="raman">B.V. Raman</option>
                    <option value="krishnamurti">Krishnamurti (KP)</option>
                    <option value="fagan_bradley">Fagan/Bradley</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-gray-600">Rahu/Ketu</span>
                  <select className="w-full rounded border bg-white p-2" value={nodeType} onChange={(e) => setNodeType(e.target.value as NodeType)}>
                    <option value="mean">Mean node</option>
                    <option value="true">True node</option>
                  </select>
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="text-gray-600">Dasha year</span>
                  <select className="w-full rounded border bg-white p-2" value={dashaYear} onChange={(e) => setDashaYear(e.target.value as DashaYearId)}>
                    {(Object.keys(DASHA_YEARS) as DashaYearId[]).map((id) => (
                      <option key={id} value={id}>
                        {DASHA_YEARS[id].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-xs text-gray-500">Place not listed? Enter coordinates (north/east positive) and an IANA time zone such as Asia/Kolkata.</p>
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Latitude" inputMode="decimal" value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} disabled={!!place} />
                <Input placeholder="Longitude" inputMode="decimal" value={manual.lon} onChange={(e) => setManual({ ...manual, lon: e.target.value })} disabled={!!place} />
                <Input placeholder="Asia/Kolkata" value={manual.tz} onChange={(e) => setManual({ ...manual, tz: e.target.value })} disabled={!!place} />
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {submitError}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? "Calculating…" : "Generate Kundli"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
