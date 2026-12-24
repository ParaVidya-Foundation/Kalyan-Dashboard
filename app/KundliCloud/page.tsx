import { PlexFonts } from "@/components/layout/plex-fonts"
import { KundliDashboard } from "@/components/users/kundliCloud/kundli-dashboard"

export default function KundlisPage() {
  return (
    <div className="font-profile-ui">
      <PlexFonts />
      <KundliDashboard />
    </div>
  )
}
