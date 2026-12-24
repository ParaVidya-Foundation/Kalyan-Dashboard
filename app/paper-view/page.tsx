"use client"

import { useState } from "react"
import { Calendar, Clock, MapPin, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartDiagram } from "@/components/charts/ChartSwitcher"
import { ChartLoading, NoChartState } from "@/components/astro/chart-guard"
import { activePeriods } from "@/lib/astro/dasha"
import { formatDms } from "@/lib/astro/math"
import { formatOffset } from "@/lib/astro/time"
import { yogasOf } from "@/lib/astro/yogas-raman"
import { useCurrentChart } from "@/lib/store"
import { dateTime, useTr } from "@/lib/i18n"

const CHART_OPTIONS = [
  { value: "1", label: "Lagna Chart (D1)" },
  { value: "9", label: "Navamsa Chart (D9)" },
  { value: "10", label: "Dashamsa Chart (D10)" },
  { value: "7", label: "Saptamsa Chart (D7)" },
]

export default function PaperViewPage() {
  const tr = useTr()
  const { chart, ready } = useCurrentChart()
  const [division, setDivision] = useState("1")
  const [style, setStyle] = useState<"north" | "south">("north")

  if (!ready) return <ChartLoading />
  if (!chart) {
    return (
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <NoChartState message="Generate a Kundli first to view the printable format." />
      </div>
    )
  }

  const tz = chart.input.place.timezone
  const fmtTime = (iso: string | null) =>
    iso ? dateTime("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso)) : "—"
  const p = chart.panchang
  const dayLengthMin = p.sunrise && p.sunset ? Math.round((Date.parse(p.sunset) - Date.parse(p.sunrise)) / 60000) : null
  const current = activePeriods(chart.dashas.vimshottari.periods, new Date())
  const yogas = yogasOf(chart).filter((y) => y.present)

  const row = (label: string, value: React.ReactNode, Icon?: typeof Calendar) => (
    <div className="flex items-center justify-between gap-4">
      <span className="font-medium text-gray-700">{tr(label)}</span>
      <span className="flex items-center gap-1 text-right text-gray-900">
        {Icon && <Icon className="h-4 w-4 text-gray-500" />}
        {value}
      </span>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="no-print border-b border-gray-200 bg-white p-4">
        <div className="container mx-auto flex max-w-5xl flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{tr("Paper View")}</h1>
            <p className="text-gray-600">{tr("Print-friendly Kundli")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={division} onValueChange={setDivision}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHART_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {tr(o.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={style} onValueChange={(v) => setStyle(v as "north" | "south")}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="north">{tr("North Indian")}</SelectItem>
                <SelectItem value="south">{tr("South Indian")}</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              {tr("Print / Save PDF")}
            </Button>
          </div>
        </div>
      </div>

      <div className="print-page mx-auto my-6 max-w-[210mm] bg-white shadow-lg">
        <div className="print-padding border-b-2 border-orange-200 p-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">जन्म कुंडली</h1>
          <p className="text-lg font-medium text-orange-600">{tr("Birth Chart (Kundli)")}</p>
        </div>

        <div className="print-padding space-y-8 p-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="space-y-3 text-sm">
              <h2 className="border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr("Personal Details")}</h2>
              {row("Name", chart.input.name)}
              {row("Gender", <span className="capitalize">{tr(chart.input.gender)}</span>)}
              {row("Date of Birth", chart.input.date, Calendar)}
              {row("Time of Birth", `${chart.input.time} (${formatOffset(chart.meta.utcOffsetMinutes)})`, Clock)}
              {row("Place", chart.input.place.name, MapPin)}
              {row("Coordinates", `${chart.input.place.latitude.toFixed(4)}°, ${chart.input.place.longitude.toFixed(4)}°`)}
            </div>
            <div className="space-y-3 text-sm">
              <h2 className="border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr("Chart Information")}</h2>
              {row("Ayanamsa", `${tr(chart.meta.ayanamsaName)} ${formatDms(chart.meta.ayanamsaValue)}`)}
              {row("Lagna", `${tr(chart.ascendant.signName)} ${formatDms(chart.ascendant.degree, false)}`)}
              {row("Sunrise / Sunset", `${fmtTime(p.sunrise)} / ${fmtTime(p.sunset)}`)}
              {row("Day length", dayLengthMin ? `${Math.floor(dayLengthMin / 60)}h ${dayLengthMin % 60}m` : "—")}
              {row("Tithi", tr(`${p.tithi.paksha} ${p.tithi.name}`))}
              {row("Nakshatra", tr("{label} pada {pada}", { label: p.nakshatra.name, pada: p.nakshatra.pada }))}
              {row("Yoga / Karana", `${tr(p.yoga.name)} / ${tr(p.karana.name)}`)}
            </div>
          </div>

          <div>
            <h2 className="mb-4 border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr(CHART_OPTIONS.find((o) => o.value === division)?.label)}</h2>
            <div className="mx-auto max-w-sm">
              <ChartDiagram chart={chart} division={Number(division)} style={style} />
            </div>
          </div>

          <div>
            <h2 className="mb-4 border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr("Planetary Positions")}</h2>
            <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-300 text-sm">
              <thead>
                <tr className="bg-gray-50">
                  {["Planet", "Sign", "Degree", "House", "Nakshatra", "Dignity"].map((h) => (
                    <th key={h} className="border border-gray-300 px-3 py-2 text-left">
                      {tr(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.planets.map((pl, i) => (
                  <tr key={pl.id} className={i % 2 ? "bg-gray-50" : "bg-white"}>
                    <td className="border border-gray-300 px-3 py-2 font-medium">
                      {tr(pl.id)}
                      {pl.retrograde && pl.id !== "Rahu" && pl.id !== "Ketu" ? " (R)" : ""}
                    </td>
                    <td className="border border-gray-300 px-3 py-2">{tr(pl.signName)}</td>
                    <td className="border border-gray-300 px-3 py-2 tabular-nums">{tr(formatDms(pl.degree, false))}</td>
                    <td className="border border-gray-300 px-3 py-2">{pl.house}</td>
                    <td className="border border-gray-300 px-3 py-2">
                      {tr(pl.nakshatra)} ({pl.pada})
                    </td>
                    <td className="border border-gray-300 px-3 py-2 capitalize">{tr(pl.dignity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div>
              <h2 className="mb-3 border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr("Vimshottari Mahadashas")}</h2>
              <ul className="space-y-1 text-sm">
                {chart.dashas.vimshottari.periods.map((md) => (
                  <li key={md.start} className={`flex justify-between ${current[0] === md ? "font-semibold text-orange-700" : ""}`}>
                    <span>{tr(md.lord)}</span>
                    <span className="tabular-nums">
                      {md.start.slice(0, 10)} → {md.end.slice(0, 10)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="mb-3 border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">{tr("Yogas")}</h2>
              <ul className="list-inside list-disc space-y-1 text-sm">
                {yogas.length ? yogas.map((y) => <li key={y.name}>{tr(y.name)}</li>) : <li>{tr("No major yogas detected")}</li>}
              </ul>
            </div>
          </div>

          <div className="border-t-2 border-orange-200 pt-6 text-center text-xs text-gray-600">
            <p>{tr("Sidereal zodiac, whole-sign houses. Calculated {date} with {name}.", { date: dateTime("en-IN", {}).format(new Date(chart.meta.generatedAt)), name: chart.meta.engine })}</p>
            <p className="mt-1 font-medium text-orange-600">{tr("Generated by Kalyan")}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
