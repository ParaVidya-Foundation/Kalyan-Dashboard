"use client"

import Link from "next/link"
import { m as motion } from "framer-motion"
import { DashboardOverview } from "@/components/dashboard/dashboard-overview"
import { ChartLoading } from "@/components/astro/chart-guard"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { Button } from "@/components/ui/button"
import { useCurrentChart } from "@/lib/store"
import { useTr } from "@/lib/i18n"

export default function DashboardPage() {
  const tr = useTr()
  const { chart, ready } = useCurrentChart()

  if (!ready) return <ChartLoading />

  if (!chart) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-h-[60vh] flex-col items-center justify-center gap-8">
        <div className="max-w-md text-center">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 }} className="mb-6">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-100 to-yellow-200 shadow-[0_8px_32px_rgba(255,244,194,0.3)]">
              <span className="text-3xl">📊</span>
            </div>
          </motion.div>
          <h2 className="mb-2 text-2xl font-semibold text-gray-900">{tr("No Kundli Found")}</h2>
          <p className="mb-6 text-gray-600">{tr("Please generate a Kundli first to view your dashboard.")}</p>
          <Link href="/">
            <Button className="bg-gradient-to-r from-yellow-400 to-yellow-600 text-white shadow-[0_4px_12px_rgba(255,244,194,0.4)] hover:from-yellow-500 hover:to-yellow-700">
              {tr("Generate Kundli")}
            </Button>
          </Link>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl">
      <Breadcrumbs />
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mb-8">
        <h1 className="mb-2 text-4xl font-semibold tracking-tight text-gray-900">{tr("Kundli Dashboard")}</h1>
        <p className="text-lg text-gray-600">{tr("Charts, dashas and calculations for {name}", { name: chart.input.name })}</p>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }}>
        <DashboardOverview />
      </motion.div>
    </div>
  )
}
