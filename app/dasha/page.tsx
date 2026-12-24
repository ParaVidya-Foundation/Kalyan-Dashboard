import { AskBooks } from "@/components/education/library/ask-books"
import { DashaOverviewView } from "@/components/astro/views"

export default function Page() {
  return (
    <>
      <DashaOverviewView />
      <AskBooks subject="predictions" question="What do the books say about judging the effects of a dasha?" className="mt-6" />
    </>
  )
}
