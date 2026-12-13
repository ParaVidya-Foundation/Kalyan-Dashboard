"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { m as motion } from "framer-motion";
import {
  Search,
  Home,
  BarChart3,
  FileText,
  User,
  Settings,
  ChevronLeft,
  ChevronRight,
  Calendar,
  ShoppingCart,
  BookOpen,
  Layers,
  PieChart,
  Cpu,
  SunMoon,
  LogOut,
  LogIn,
  Grid,
  MapPin,
  Database,
  Layers2,
  Menu,
} from "lucide-react";
import clsx from "clsx";
import { useAuth } from "@/components/auth/auth-provider";

/* Icon registry */
const Icons: Record<string, React.ComponentType<any>> = {
  Search,
  Home,
  BarChart3,
  FileText,
  User,
  Settings,
  Calendar,
  ShoppingCart,
  BookOpen,
  Layers,
  PieChart,
  Cpu,
  SunMoon,
  LogOut,
  Grid,
  MapPin,
  Database,
  Layers2,
  Menu,
};

/* Type definitions */
type NavItem = {
  name: string;
  href?: string;
  icon?: keyof typeof Icons;
  children?: NavItem[];
};

const SIDEBAR_SECTIONS: { title?: string; items: NavItem[] }[] = [

  {
    title: "Main",
    items: [
      { name: "Home", href: "/", icon: "Home" },
      { name: "Profile", href: "/profile", icon: "User" },
      { name: "Store", href: "/store", icon: "ShoppingCart" },
      { name: "Research", href: "/research", icon: "FileText" },
      { name: "Education", href: "/education", icon: "BookOpen" },
    ],
  },
  {
    title: "Kundli & Charts",
    items: [

          { name: "D1 - Lagna Chart", href: "/charts/d1" },
          { name: "Planetary Positions", href: "/charts/planets" },
          { name: "House Report", href: "/charts/houses" },
          { name: "Aspects & Conjunctions", href: "/charts/aspects" },
          { name: "Yogas & Doshas", href: "/charts/yogas" },
  
    ],
  },
  {
    title: "Today",
    items: [
      { name: "Daily Panchang", href: "/panchang", icon: "Calendar" },
      { name: "Muhurta", href: "/muhurta", icon: "SunMoon" },
    ],
  },
  {
    title: "Divisional Charts",
    items: [
      { name: "D2 - Hora", href: "/charts/d2" },
      { name: "D3 - Drekkana", href: "/charts/d3" },
      { name: "D4 - Chaturthamsa", href: "/charts/d4" },
      { name: "D7 - Saptamsa", href: "/charts/d7" },
      { name: "D9 - Navamsa", href: "/charts/d9" },
      { name: "D10 - Dasamsa", href: "/charts/d10" },
      { name: "D12 - Dwadashamsa", href: "/charts/d12" },
      { name: "D16 - Kalamsa", href: "/charts/d16" },
      { name: "D20 - Vimsamsa", href: "/charts/d20" },
      { name: "D24 - Chaturvimshamsa", href: "/charts/d24" },
      { name: "D30 - Trimshamsa", href: "/charts/d30" },
      { name: "D45 - Akshavedamsa", href: "/charts/d45" },
      { name: "D60 - Shashtiamsa", href: "/charts/d60" },
    ],
  },
  {
    title: "Advanced Charts",
    items: [
      { name: "Life Prediction Chart", href: "/advanced/life-prediction" },
      { name: "Cosmic DNA Chart", href: "/advanced/cosmic-dna" },
      { name: "Rectification Tools", href: "/advanced/rectification" },
      { name: "Famous Comparison", href: "/advanced/celebrity-compare" },
    ],
  },
  {
    title: "Dasha System",
    items: [
      { name: "All Dasha Overview", href: "/dasha" },
      { name: "Vimshottari Dasha", href: "/dasha/vimshottari" },
      { name: "Chara Dasha", href: "/dasha/chara" },
      { name: "Yogini Dasha", href: "/dasha/yogini" },
      { name: "Varshphal (Annual)", href: "/dasha/varshphal" },
    ],
  },
  {
    title: "AI Features",
    items: [
      { name: "AI Dasha Predictions", href: "/ai/dasha" },
      { name: "AI Remedies & Solutions", href: "/ai/remedies" },
      { name: "AI Chatbot", href: "/ai/chat" },
      { name: "PDF Summary Generator", href: "/ai/pdf" },
    ],
  },
  {
    title: "Calculations",
    items: [
      { name: "Saptavarga", href: "/calculations/saptavarga" },
      { name: "Ashtakavarga", href: "/calculations/ashtakavarga" },
      { name: "Shadbala", href: "/calculations/shadbala" },
      { name: "Shadow Planets", href: "/calculations/shadow-planets" },
      { name: "Transits", href: "/calculations/transits" },
    ],
  },
  {
    title: "Learning & Research",
    items: [
      { name: "Education Books", href: "/education/Books" },
      { name: "Research Papers", href: "/research/research-papers" },
      { name: "AI Blogs", href: "/research/aiblogs" },
      { name: "Blogs", href: "/research/blogs" },
      { name: "Saved Papers", href: "/SavedPaper" },
    ],
  },
  {
    title: "Store",
    items: [
      { name: "All Products", href: "/store" },
      { name: "Gemstones", href: "/store/gems" },
      { name: "Accessories", href: "/store/accessories" },
      { name: "Perfume", href: "https://anandrasa.com" },
      { name: "Poster", href: "/store/poster" },
      { name: "Bracelet", href: "/store/accessories" },
      { name: "Cart", href: "/Cart" },
    ],
  },
  {
    title: "Preferences",
    items: [
      { name: "Settings", href: "/settings", icon: "Settings" },
      { name: "Privacy", href: "/privacy" },
      { name: "Terms", href: "/terms" },
      { name: "Contact", href: "/contact" },
    ],
  },
];

/** Saved collapse choice. (The old "sidebarCollapsed" key was written but never read, so it is ignored.) */
const COLLAPSE_KEY = "kalyan-sidebar-collapsed";

/** Compact label for collapsed links without an icon: "D9 - Navamsa" → "D9", "Life Prediction Chart" → "LP". */
function shortLabel(name: string): string {
  const code = name.match(/^(D\d+)\b/);
  if (code) return code[1];
  return name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export default function Sidebar({ className }: { className?: string }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { status, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
      if (window.innerWidth >= 768) {
        setMobileOpen(false);
      }
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Restore the saved choice; with none, start collapsed on narrower laptops so the page
  // and the chatbot both have room.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem(COLLAPSE_KEY);
    setCollapsed(saved === null ? window.innerWidth < 1440 : saved === "true");
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) localStorage.setItem(COLLAPSE_KEY, collapsed.toString());
  }, [collapsed, restored]);

  // The sidebar stays mounted across navigations: keep the active link visible in its list.
  useEffect(() => {
    document
      .querySelector('nav[aria-label="Sidebar"] [aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen(!mobileOpen);
    } else {
      setCollapsed(!collapsed);
    }
  };


  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    setQuery("");
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-[55] md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      
      {/* Mobile Menu Button */}
      {isMobile && (
        <button
          onClick={toggleSidebar}
          className="fixed bottom-5 left-5 z-40 p-3 bg-white rounded-full shadow-lg ring-1 ring-gray-200 md:hidden"
          aria-label="Toggle sidebar"
        >
          <Menu className="h-5 w-5 text-gray-700" />
        </button>
      )}

      <aside
        style={{ width: collapsed && !isMobile ? 80 : 288 }}
        className={clsx(
          "fixed top-0 left-0 z-[60] flex h-[100dvh] shrink-0 flex-col overflow-hidden",
          "transition-[width,transform] duration-300 ease-[cubic-bezier(0.19,1,0.22,1)]",
          "md:sticky md:top-[var(--header-h,64px)] md:z-30 md:h-[calc(100dvh-var(--header-h,64px))]",
          "bg-white/95 backdrop-blur-xl border-r border-gray-100/80",
          "shadow-[0_0_24px_rgba(255,244,194,0.08)]",
          // Off-canvas drawer below md (CSS-driven so the first paint is already correct).
          !mobileOpen && "-translate-x-full md:translate-x-0",
          className
        )}
      >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100/60">
        <div className={clsx("flex items-center", collapsed && "justify-center w-full")}>
          {!collapsed ? (
            <Link href="/" className="flex items-center gap-2">
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="h-9 w-9 bg-gradient-to-br from-yellow-400 to-yellow-600 rounded-lg flex items-center justify-center text-white font-semibold shadow-[0_4px_12px_rgba(255,244,194,0.4)]"
              >
                K
              </motion.div>
              <span className="text-lg font-semibold text-gray-900 tracking-tight">
                Kalyan
              </span>
            </Link>
          ) : (
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="h-9 w-9 bg-gradient-to-br from-yellow-400 to-yellow-600 rounded-lg flex items-center justify-center text-white font-semibold shadow-[0_4px_12px_rgba(255,244,194,0.4)]"
            >
              K
            </motion.div>
          )}
        </div>
        {!isMobile && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg hover:bg-gray-100/80 transition-colors"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-5 w-5 text-gray-600" />
            ) : (
              <ChevronLeft className="h-5 w-5 text-gray-600" />
            )}
          </motion.button>
        )}
      </div>

      {/* Search */}
      <div className="px-4 py-3 border-b border-gray-100/60">
        <form onSubmit={handleSearchSubmit} className="relative">
          {!collapsed && (
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-full rounded-lg border border-gray-200/60 bg-gray-50/50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-300/50 focus:outline-none transition-all"
            />
          )}
          <Search
            onClick={() => !collapsed && handleSearchSubmit()}
            className={clsx(
              "absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-gray-400",
              collapsed && "left-1/2 -translate-x-1/2"
            )}
            size={18}
          />
        </form>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-4" role="navigation" aria-label="Sidebar">
        {SIDEBAR_SECTIONS.map((section, i) => (
          <div key={section.title || `section-${i}`}>
            {i > 0 && <div className="h-px bg-gray-200 dark:bg-neutral-800 my-2" />}
            {section.title && !collapsed && (
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {section.title}
              </div>
            )}

            <div className="mt-1 space-y-1">
              {section.items.flatMap((item) => {
                const Icon = item.icon ? Icons[item.icon] : null;
                const entries = item.children && item.children.length > 0 ? item.children : [item];
                return entries.map((linkItem) => {
                  const targetHref = linkItem.href || item.href || "#";
                  const isActive = pathname === targetHref;
                  return (
                    <motion.div
                      key={`${item.name}-${linkItem.name || targetHref}`}
                      whileHover={{ x: 2 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Link
                        href={targetHref}
                        className={clsx(
                          "flex items-center gap-3 px-2 py-2 rounded-lg text-sm transition-all",
                          isActive
                            ? "bg-yellow-50/80 text-gray-900 font-medium shadow-[0_2px_8px_rgba(255,244,194,0.3)] border border-yellow-200/40"
                            : "text-gray-700 hover:bg-gray-50/80",
                          collapsed && "justify-center"
                        )}
                        aria-current={isActive ? "page" : undefined}
                        title={collapsed ? linkItem.name || item.name : undefined}
                        onClick={() => isMobile && setMobileOpen(false)}
                      >
                        {Icon ? (
                          <Icon className="h-4 w-4 shrink-0" />
                        ) : (
                          collapsed && (
                            <span className="flex h-7 w-9 items-center justify-center rounded-md bg-gray-100 text-[10px] font-semibold text-gray-600">
                              {shortLabel(linkItem.name || item.name)}
                            </span>
                          )
                        )}
                        {!collapsed && (linkItem.name || item.name)}
                      </Link>
                    </motion.div>
                  );
                });
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-gray-100/60 space-y-2">
        <motion.button
          whileHover={{ x: 2 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => (status === "signed-in" ? void signOut() : router.push(`/login?next=${encodeURIComponent(pathname)}`))}
          disabled={status === "loading"}
          aria-label={status === "signed-in" ? "Log out" : "Sign in"}
          className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-gray-100/80 transition-colors w-full text-sm text-gray-700 disabled:opacity-60"
        >
          {status === "signed-in" ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
          {!collapsed && (status === "signed-in" ? "Log out" : "Sign in")}
        </motion.button>
      </div>
    </aside>
    </>
  );
}
