"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { MatchReport } from "@/components/MatchMaking/report"
import { ChartLoading } from "@/components/astro/chart-guard"
import { Button } from "@/components/ui/button"
import { useMatchStore } from "@/lib/match-store"

export default function MatchingPage() {
  const result = useMatchStore((s) => s.result)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    Promise.resolve(useMatchStore.persist.rehydrate()).finally(() => setHydrated(true))
  }, [])

  if (!hydrated) return <ChartLoading />
  if (!result) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <h1 className="text-2xl font-semibold text-gray-900">No match report yet</h1>
        <p className="mt-2 text-gray-600">Enter both partners&apos; birth details to calculate Guna Milan.</p>
        <Link href="/match-making" className="mt-6 inline-block">
          <Button>Start matching</Button>
        </Link>
      </div>
    )
  }

  return <MatchReport result={result} />
}
