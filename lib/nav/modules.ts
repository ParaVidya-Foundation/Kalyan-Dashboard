import {
  Aperture,
  BotMessageSquare,
  CalendarDays,
  ChartNoAxesGantt,
  Clock3,
  Crown,
  Dna,
  Eclipse,
  FileText,
  FolderHeart,
  Gauge,
  Gem,
  Grid3x3,
  HeartHandshake,
  Home,
  Hourglass,
  LayoutDashboard,
  MoonStar,
  Orbit,
  ScrollText,
  Route,
  Sparkles,
  SquareStack,
  SunMoon,
  TimerReset,
  Users,
} from "lucide-react"
import { AspectsIcon, BinduIcon, HousesIcon, KundliIcon, SaptavargaIcon, ShadbalaIcon, SolarReturnIcon, TransitIcon, VimshottariIcon, YoginiIcon, ZodiacWheelIcon, type IconComponent } from "@/components/icons/astro-icons"

/**
 * The one list of astrology modules. The sidebar, the compact rail and the search all read it,
 * so a module added here appears everywhere. Store, research and account pages live in the
 * site header, the account menu and the footer.
 */
export type NavModule = {
  href: string
  label: string
  /** One short line shown under the label in search results. */
  desc: string
  icon: IconComponent
  /** Varga code shown as a badge in place of the icon. */
  code?: string
  /** Other names and topics people search for. Only list what the page really covers. */
  aliases: string[]
  /** The page exists but its feature isn't built yet. */
  soon?: boolean
  /** Pages below this path count as part of the module. */
  nested?: boolean
}

export type NavSection = { id: string; title: string; icon: IconComponent; items: NavModule[] }

const varga = (n: number, label: string, desc: string, aliases: string[]): NavModule => ({
  href: `/charts/d${n}`,
  label,
  desc,
  icon: SquareStack,
  code: `D${n}`,
  aliases: [String(n), "varga", ...aliases],
})

export const NAV_SECTIONS: NavSection[] = [
  {
    id: "kundli",
    title: "Kundli",
    icon: MoonStar,
    items: [
      { href: "/dashboard", label: "Dashboard", desc: "Everything for the open Kundli", icon: LayoutDashboard, aliases: ["overview", "summary"] },
      { href: "/", label: "New Kundli", desc: "Generate a birth chart", icon: Home, aliases: ["create kundli", "generate kundli", "kundali", "janam kundli", "horoscope", "birth details", "home"] },
      { href: "/KundliCloud", label: "Saved Kundlis", desc: "Open, edit or delete a Kundli", icon: FolderHeart, aliases: ["my kundlis", "kundli cloud", "library", "edit kundli", "delete kundli", "previous", "history"] },
      { href: "/match-making", label: "Match Making", desc: "Compare two charts for marriage", icon: HeartHandshake, nested: true, aliases: ["matchmaking", "guna milan", "kundli milan", "ashtakoot", "marriage compatibility", "relationship", "couple", "partner", "vivah", "shaadi"] },
    ],
  },
  {
    id: "birth-chart",
    title: "Birth Chart",
    icon: Aperture,
    items: [
      { href: "/charts/d1", label: "Lagna Chart", desc: "The main birth chart", icon: KundliIcon, code: "D1", aliases: ["1", "rashi chart", "rasi", "ascendant", "janma", "natal", "birth chart", "varga"] },
      { href: "/charts/planets", label: "Planetary Positions", desc: "Signs, nakshatras and dignity", icon: Orbit, aliases: ["planets", "graha", "nakshatra", "degrees", "retrograde", "combust", "exalted", "debilitated"] },
      { href: "/charts/houses", label: "House Report", desc: "The twelve bhavas and Bhava Chalit", icon: HousesIcon, aliases: ["houses", "bhava", "chalit", "cusps", "sripati", "house lords"] },
      { href: "/charts/aspects", label: "Aspects & Conjunctions", desc: "How the planets influence each other", icon: AspectsIcon, aliases: ["drishti", "yuti", "conjunction"] },
      { href: "/charts/yogas", label: "Yogas & Doshas", desc: "Raja yogas, Manglik and Kaal Sarp", icon: Crown, aliases: ["manglik", "mangal dosha", "kuja dosha", "kaal sarp", "kalsarpa", "gaja kesari", "raj yoga", "kemadruma", "neecha bhanga", "viparita"] },
    ],
  },
  {
    id: "today",
    title: "Today & Timing",
    icon: SunMoon,
    items: [
      { href: "/panchang", label: "Daily Panchang", desc: "Tithi, nakshatra, sunrise and Rahu Kaal", icon: CalendarDays, aliases: ["panchangam", "tithi", "karana", "vara", "sunrise", "sunset", "moonrise", "rahu kaal", "rahu kalam", "almanac", "calendar", "today"] },
      { href: "/muhurta", label: "Muhurta", desc: "Best and worst hours of the day", icon: Clock3, aliases: ["muhurat", "shubh muhurat", "auspicious time", "choghadiya", "abhijit", "good time"] },
      { href: "/calculations/transits", label: "Transits", desc: "Current planets and Sade Sati", icon: TransitIcon, aliases: ["gochar", "sade sati", "sadhe sati", "saturn", "shani", "tara", "current planets"] },
    ],
  },
  {
    id: "dasha",
    title: "Dasha Periods",
    icon: Hourglass,
    items: [
      { href: "/dasha", label: "Dasha Overview", desc: "All period systems side by side", icon: ChartNoAxesGantt, aliases: ["all dasha overview", "dasa", "mahadasha", "periods", "timeline"] },
      { href: "/dasha/vimshottari", label: "Vimshottari Dasha", desc: "120-year Moon nakshatra cycle", icon: VimshottariIcon, aliases: ["mahadasha", "antardasha", "pratyantar", "bhukti", "vimsottari"] },
      { href: "/dasha/yogini", label: "Yogini Dasha", desc: "36-year cycle of eight yoginis", icon: YoginiIcon, aliases: ["mangala", "pingala", "sankata"] },
      { href: "/dasha/chara", label: "Chara Dasha", desc: "Jaimini sign-based periods", icon: ZodiacWheelIcon, aliases: ["jaimini", "char dasha", "sign dasha"] },
      { href: "/dasha/varshphal", label: "Varshphal", desc: "Annual solar-return chart", icon: SolarReturnIcon, aliases: ["annual", "varshaphal", "tajika", "muntha", "solar return", "yearly"] },
    ],
  },
  {
    id: "divisional",
    title: "Divisional Charts",
    icon: SquareStack,
    items: [
      varga(2, "Hora", "Wealth and finances", ["money", "finance"]),
      varga(3, "Drekkana", "Siblings and courage", ["dreshkana", "brothers", "sisters"]),
      varga(4, "Chaturthamsa", "Fortune and property", ["chaturthamsha", "home", "house property", "land"]),
      varga(7, "Saptamsa", "Children and creativity", ["saptamsha", "progeny", "kids"]),
      varga(9, "Navamsa", "Marriage, dharma and life path", ["navamsha", "navmansh", "navamansh", "spouse", "marriage chart"]),
      varga(10, "Dasamsa", "Career and profession", ["dashamsha", "dashamansh", "job", "work", "business"]),
      varga(12, "Dwadashamsa", "Parents and ancestors", ["dvadasamsa", "mother", "father"]),
      varga(16, "Kalamsa", "Spiritual path and inner peace", ["shodasamsa", "shodashamsha"]),
      varga(20, "Vimsamsa", "Spiritual progress", ["vimshamsha", "worship", "spirituality"]),
      varga(24, "Chaturvimshamsa", "Education and learning", ["siddhamsa", "studies"]),
      varga(27, "Saptavimshamsa", "Strength and weakness", ["bhamsa", "nakshatramsa", "saptavimsamsa", "vitality"]),
      varga(30, "Trimshamsa", "Difficulties and misfortune", ["trimsamsa", "evils", "problems", "challenges"]),
      varga(40, "Khavedamsa", "Auspicious and inauspicious effects", ["chatvarimshamsa", "khavedamsha", "maternal"]),
      varga(45, "Akshavedamsa", "Character and nature", ["akshavedamsha", "personality"]),
      varga(60, "Shashtiamsa", "The finest division of the chart", ["shashtiamsha", "past life", "karma"]),
    ],
  },
  {
    id: "strength",
    title: "Strength & Calculations",
    icon: Gauge,
    items: [
      { href: "/calculations/shadbala", label: "Shadbala", desc: "Six-fold planetary strength", icon: ShadbalaIcon, aliases: ["strength", "bala", "planet strength"] },
      { href: "/calculations/ashtakavarga", label: "Ashtakavarga", desc: "Bindu points by sign", icon: BinduIcon, aliases: ["ashtakvarga", "bindu", "sarvashtakavarga", "sav", "bav", "points"] },
      { href: "/calculations/saptavarga", label: "Saptavarga", desc: "Dignity across seven vargas", icon: SaptavargaIcon, aliases: ["seven vargas", "dignity"] },
      { href: "/calculations/shadow-planets", label: "Shadow Planets", desc: "Gulika, Mandi and the upagrahas", icon: Eclipse, aliases: ["upagraha", "gulika", "mandi", "dhuma", "aprakasha"] },
    ],
  },
  {
    id: "insights",
    title: "Predictions & Insights",
    icon: Sparkles,
    items: [
      { href: "/advanced/life-prediction", label: "Life Prediction", desc: "Reading by area of life", icon: Route, aliases: ["life prediction chart", "predictions", "forecast", "future"] },
      { href: "/numerology/lo-shu-grid", label: "Lo Shu Grid", desc: "Numerology from your date of birth", icon: Grid3x3, nested: true, aliases: ["numerology", "loshu", "mulank", "bhagyank", "driver", "conductor"] },
      { href: "/ai/dasha", label: "AI Dasha Predictions", desc: "Period-by-period reading", icon: Hourglass, aliases: ["dasha reading", "period prediction"] },
      { href: "/ai/remedies", label: "AI Remedies & Solutions", desc: "Coming soon", icon: Gem, soon: true, aliases: ["upay", "remedy"] },
      { href: "/scripture", label: "Scripture AI", desc: "Ask the Gita, with verses and sources", icon: ScrollText, nested: true, aliases: ["gita", "vedas", "upanishads", "puranas", "shloka", "scriptures", "commentary"] },
      { href: "/ai/chat", label: "AI Chatbot", desc: "Ask about your kundli", icon: BotMessageSquare, aliases: ["chat", "ask"] },
      { href: "/ai/pdf", label: "PDF Report Centre", desc: "Make and download your reports", icon: FileText, aliases: ["report", "download", "print", "pdf"] },
      { href: "/advanced/cosmic-dna", label: "Cosmic DNA Chart", desc: "Coming soon", icon: Dna, soon: true, aliases: [] },
      { href: "/birth-time-rectification", label: "Birth Time Rectification", desc: "Compare possible birth times", icon: TimerReset, aliases: ["unknown birth time", "btr"] },
      { href: "/advanced/celebrity-compare", label: "Famous Comparison", desc: "Coming soon", icon: Users, soon: true, aliases: ["celebrity"] },
    ],
  },
]

export const NAV_MODULES: NavModule[] = NAV_SECTIONS.flatMap((s) => s.items)

const BY_HREF = new Map(NAV_MODULES.map((m) => [m.href, m]))
export const moduleByHref = (href: string): NavModule | undefined => BY_HREF.get(href)

/** The module a page belongs to, if any. */
export function moduleForPath(pathname: string): NavModule | undefined {
  return BY_HREF.get(pathname) ?? NAV_MODULES.find((m) => m.nested && pathname.startsWith(`${m.href}/`))
}

export const sectionOf = (href: string): NavSection | undefined =>
  NAV_SECTIONS.find((s) => s.items.some((m) => m.href === href))

/** Shown in the search panel before the visitor has any history of their own. */
export const STARTER_MODULES = ["/charts/d1", "/charts/d9", "/dasha/vimshottari", "/match-making", "/panchang"]

/** "D9 Navamsa" for vargas, the plain label otherwise. */
export const fullLabel = (m: NavModule): string => (m.code ? `${m.code} ${m.label}` : m.label)
