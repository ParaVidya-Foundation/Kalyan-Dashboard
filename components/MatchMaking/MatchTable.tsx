"use client"

import { m as motion } from "framer-motion"
import type { MatchResponse } from "@/lib/api"

function tone(score: number, max: number) {
  const r = score / max
  if (r >= 0.75) return { text: "text-emerald-600", bg: "bg-emerald-50 border-emerald-200", label: "Good" }
  if (r > 0) return { text: "text-amber-600", bg: "bg-amber-50 border-amber-200", label: "Average" }
  return { text: "text-[#FF4D67]", bg: "bg-red-50 border-red-200", label: "Bad" }
}

export default function MatchTable({ result }: { result: MatchResponse }) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <h2 className="text-lg font-semibold text-gray-900">Ashtakoota breakdown</h2>
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white">
        {result.match.kootas.map((k, i) => {
          const t = tone(k.score, k.max)
          return (
            <motion.div
              key={k.name}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="grid grid-cols-1 gap-2 border-t border-gray-100 px-5 py-4 first:border-t-0 sm:grid-cols-[1.2fr_0.6fr_1.6fr]"
            >
              <div>
                <p className="font-semibold text-gray-900">{k.name}</p>
                <p className="text-xs text-gray-500">{k.description}</p>
              </div>
              <div>
                <span className={`inline-block rounded-full border px-3 py-1 text-sm font-semibold ${t.bg} ${t.text}`}>
                  {k.score} / {k.max}
                </span>
              </div>
              <p className="text-sm text-gray-600">
                {result.boy.name}: {k.boy} · {result.girl.name}: {k.girl}
              </p>
            </motion.div>
          )
        })}
      </div>

      {result.match.southIndian && (
        <>
          <h2 className="pt-2 text-lg font-semibold text-gray-900">South Indian checks</h2>
          <p className="text-xs text-gray-500">Reported beside the 36 points, not added to them.</p>
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white">
            {result.match.southIndian.map((k) => (
              <div key={k.id} className="grid grid-cols-1 gap-2 border-t border-gray-100 px-5 py-4 first:border-t-0 sm:grid-cols-[1.2fr_0.6fr_1.6fr]">
                <div>
                  <p className="font-semibold text-gray-900">{k.name}</p>
                  <p className="text-xs text-gray-500">{k.source ?? "Requires validation: no source checked"}</p>
                </div>
                <div>
                  <span
                    className={`inline-block rounded-full border px-3 py-1 text-sm font-semibold ${k.agrees ? "border-emerald-200 bg-emerald-50 text-emerald-600" : "border-red-200 bg-red-50 text-[#FF4D67]"}`}
                  >
                    {k.agrees ? "Agrees" : "Does not agree"}
                  </span>
                </div>
                <p className="text-sm text-gray-600" title={k.rule}>
                  {k.detail}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {[result.boy, result.girl].map((p) => (
          <div key={p.name} className="rounded-2xl border border-gray-100 bg-white p-5 text-sm">
            <p className="font-semibold text-gray-900">{p.name}</p>
            <p className="mt-1 text-gray-600">
              Lagna {p.ascendant} · Moon {p.moonSign} · {p.nakshatra} pada {p.pada}
            </p>
            <p className="mt-1 text-gray-600">Mangal dosha: {p.manglik.fromLagna || p.manglik.fromMoon ? "present" : "absent"}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-2xl border border-gray-100 bg-gray-50 p-5 text-sm text-gray-700">
        <p>
          <b>Mangal dosha:</b> {result.manglik.note}
        </p>
        {result.match.doshas.nadi && (
          <p>
            <b>Nadi dosha:</b> both share the same Nadi, traditionally the most serious mismatch.
          </p>
        )}
        {result.match.doshas.bhakoot && (
          <p>
            <b>Bhakoot dosha:</b> Moon signs are in a 2/12, 5/9 or 6/8 relationship.
          </p>
        )}
        {result.match.doshas.gana && (
          <p>
            <b>Gana dosha:</b> temperaments are incompatible.
          </p>
        )}
        {result.match.notes?.map((n) => (
          <p key={n}>
            <b>Note:</b> {n}
          </p>
        ))}
      </div>
    </div>
  )
}
