"use client"

import { useEffect, useState } from "react"
import { Calendar, Clock, MapPin, User } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PlaceSearch } from "@/components/astro/place-search"
import type { BirthInput, BirthPlace } from "@/lib/astro/types"

export type PartnerFormData = BirthInput

/** Partner birth-details card. Calls `onChange` with a complete BirthInput, or null while incomplete. */
export default function MatchMaking({
  title,
  defaultGender,
  onChange,
}: {
  title: string
  defaultGender: "male" | "female"
  onChange: (value: PartnerFormData | null) => void
}) {
  const [name, setName] = useState("")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [gender, setGender] = useState<"male" | "female">(defaultGender)
  const [place, setPlace] = useState<BirthPlace | null>(null)

  useEffect(() => {
    onChange(name.trim() && date && time && place ? { name: name.trim(), date, time, gender, place } : null)
  }, [name, date, time, gender, place, onChange])

  const id = title.replace(/\s+/g, "-").toLowerCase()

  return (
    <Card className="w-full max-w-sm rounded-2xl border border-white/20 bg-white/60 shadow-xl backdrop-blur-xl">
      <CardHeader className="pb-2 text-center">
        <CardTitle className="text-xl font-semibold tracking-tight text-gray-900">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor={`${id}-name`} className="flex items-center gap-2 text-gray-700">
            <User className="h-4 w-4" /> Name
          </Label>
          <Input id={`${id}-name`} placeholder="Enter name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-dob`} className="flex items-center gap-2 text-gray-700">
            <Calendar className="h-4 w-4" /> Date of Birth
          </Label>
          <Input id={`${id}-dob`} type="date" min="1800-01-01" max="2200-12-31" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-tob`} className="flex items-center gap-2 text-gray-700">
            <Clock className="h-4 w-4" /> Time of Birth
          </Label>
          <Input id={`${id}-tob`} type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-pob`} className="flex items-center gap-2 text-gray-700">
            <MapPin className="h-4 w-4" /> Place of Birth
          </Label>
          <PlaceSearch id={`${id}-pob`} value={place} onChange={setPlace} />
        </div>
        <div className="flex gap-4 text-sm">
          {(["male", "female"] as const).map((g) => (
            <label key={g} className="flex items-center gap-2 capitalize">
              <input type="radio" name={`${id}-gender`} checked={gender === g} onChange={() => setGender(g)} /> {g}
            </label>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
