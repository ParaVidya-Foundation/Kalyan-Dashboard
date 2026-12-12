"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { m as motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import MatchMaking, { type PartnerFormData } from "@/components/forms/match-making-form"
import MovingGradient from "@/components/common/MovingGradient"
import { astroAPI } from "@/lib/api"
import { useMatchStore } from "@/lib/match-store"

export default function MatchMakingPage() {
  const router = useRouter()
  const setResult = useMatchStore((s) => s.setResult)
  const [partnerOne, setPartnerOne] = useState<PartnerFormData | null>(null)
  const [partnerTwo, setPartnerTwo] = useState<PartnerFormData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onOne = useCallback((v: PartnerFormData | null) => setPartnerOne(v), [])
  const onTwo = useCallback((v: PartnerFormData | null) => setPartnerTwo(v), [])

  const handleGenerateReport = async () => {
    if (!partnerOne || !partnerTwo) {
      setError("Please complete both partner profiles, choosing each birthplace from the list.")
      return
    }
    // Ashtakoota is directional: the male chart is the "boy" side when genders differ.
    const [boy, girl] = partnerOne.gender === "female" && partnerTwo.gender === "male" ? [partnerTwo, partnerOne] : [partnerOne, partnerTwo]
    setLoading(true)
    setError(null)
    try {
      const result = await astroAPI.match(boy, girl)
      setResult(result)
      router.push("/match-making/MatchMakingReport")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not compute the match")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-6">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <MovingGradient />
      </div>

      <h1 className="z-10 mb-8 text-3xl font-bold">Match Making</h1>

      <div className="z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 md:grid-cols-3">
        <MatchMaking title="Partner 1" defaultGender="male" onChange={onOne} />
        <motion.div className="flex justify-center text-5xl" animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
          ❤️
        </motion.div>
        <MatchMaking title="Partner 2" defaultGender="female" onChange={onTwo} />
      </div>

      {error && (
        <p className="z-10 mt-6 rounded bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <Button
        onClick={handleGenerateReport}
        disabled={loading}
        className="z-10 mt-8 rounded-xl bg-pink-600 px-8 py-3 text-lg text-white shadow-md hover:bg-pink-700"
      >
        {loading ? "Calculating…" : "Generate Match Report"}
      </Button>
    </div>
  )
}
