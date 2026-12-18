import { redirect } from "next/navigation"

/** The menu's "Saved Papers": part of the research pages now. */
export default function SavedPapersPage() {
  redirect("/research/my/library")
}
