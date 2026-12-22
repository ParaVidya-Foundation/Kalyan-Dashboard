import { redirect } from "next/navigation"

/** Privacy has one place now, in the settings. Kept for old links. */
export default function ProfilePrivacyPage() {
  redirect("/settings/privacy")
}
