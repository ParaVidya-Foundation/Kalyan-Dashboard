"use client"

import { Btn, Empty } from "@/components/research/library/kit"
import { MAIN } from "@/components/research/library/styles"
import { useTr } from "@/lib/i18n"

export default function ArticleError({ reset }: { reset: () => void }) {
  const tr = useTr()
  return <div className={MAIN}><Empty title="This article can't be shown right now"><p>{tr("Please try again later.")}</p><Btn className="mt-5" onClick={reset}>{tr("Try again")}</Btn></Empty></div>
}
