import {
  CalendarDays, CalendarSync, CircleDot, Clock, Compass, Crown, Dumbbell, Eye, Grid3x3, HeartHandshake, Home, Hourglass, Landmark, Languages, Leaf,
  MessageCircleQuestion, Orbit, ScrollText, Sparkles, Split, Star, Target, TrendingUp, TriangleAlert, type LucideIcon,
} from "lucide-react"
import type { CategoryId } from "@/lib/library/types"

/** An icon for each library topic. */
export const CATEGORY_ICON: Record<CategoryId, LucideIcon> = {
  foundations: Landmark, grahas: Orbit, rashis: CircleDot, bhavas: Home, nakshatras: Star, dignity: Crown, aspects: Eye, karakas: Target,
  vargas: Grid3x3, strength: Dumbbell, yogas: Sparkles, doshas: TriangleAlert, dashas: Hourglass, panchang: CalendarDays, muhurta: Clock,
  matching: HeartHandshake, prediction: TrendingUp, prashna: MessageCircleQuestion, jaimini: Compass, tajika: CalendarSync, kp: Split, remedies: Leaf, texts: ScrollText, sanskrit: Languages,
}
