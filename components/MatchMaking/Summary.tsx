"use client"
import { Heart } from "lucide-react"

export default function CoupleScore({
  name1,
  name2,
  summary,
  score,
  max = 36,
}: {
  name1: string
  name2: string
  summary: string
  score: number
  max?: number
}) {
  const color = score >= 25 ? "text-green-600" : score >= 18 ? "text-amber-600" : "text-red-600"
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 rounded-[32px] border border-gray-100 bg-white p-8 shadow-[0_20px_60px_rgba(0,0,0,0.06)]">
      <div className="flex w-full flex-col items-center gap-1">
        <span className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gray-500">Couple</span>
        <div className="flex items-center gap-2 text-xl font-semibold text-gray-900">
          <span>{name1}</span>
          <Heart className="h-5 w-5 fill-red-500 text-red-500" />
          <span>{name2}</span>
        </div>
      </div>
      <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
      <div className="flex w-full items-center justify-between gap-6">
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-gray-500">Guna Milan</span>
          <span className={`text-5xl font-bold ${color}`}>
            {score}
            <span className="text-2xl text-gray-400">/{max}</span>
          </span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-gray-500">Verdict</span>
          <span className="max-w-[260px] text-right text-[15px] font-medium leading-snug text-gray-700">{summary}</span>
        </div>
      </div>
    </div>
  )
}
