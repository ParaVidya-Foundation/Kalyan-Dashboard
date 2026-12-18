"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m as motion } from "framer-motion";
import {
  BookMarked,
  Layers,
  Menu,
  ScrollText,
  Settings,
  ShoppingBag,
  User,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { dashboardNavLinks } from "@/lib/dashboard-data";
import { useTr } from "@/lib/i18n"

const ITEM = "flex min-h-12 items-center gap-4 rounded-lg px-3 text-base outline-none transition-colors hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-amber-600"

type DashboardShellProps = {
  /** Leave out on pages that show their own heading. */
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  rightPanel?: ReactNode;
};

const iconMap = {
  User,
  ShoppingBag,
  Settings,
  ScrollText,
  BookMarked,
  Layers,
} as const;

export function DashboardShell({
  title,
  description,
  actions,
  children,
  rightPanel: _rightPanel,
}: DashboardShellProps) {
  const tr = useTr()
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="relative isolate z-[1] min-h-[100vh] bg-white font-inter lg:flex">
      {/* Fixed to the window's edge; globals.css moves the site footer clear of it. On phones it is a row of icons under the header. */}
      <nav
        data-dock={collapsed ? "narrow" : "wide"}
        aria-label={tr("Menu")}
        className={cn(
          "sticky top-14 z-20 flex shrink-0 justify-around border-b border-stone-200 bg-white px-2 py-1 md:top-16 lg:fixed lg:bottom-0 lg:left-0 lg:flex-col lg:justify-start lg:gap-1 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-3 lg:py-6",
          collapsed ? "lg:w-[4.75rem]" : "lg:w-60",
        )}
      >
        {dashboardNavLinks.map((link) => {
          const Icon = iconMap[link.icon] ?? Menu
          const active = pathname === link.href
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              title={tr(link.label)}
              className={cn(ITEM, active ? "font-semibold text-stone-950" : "text-stone-700")}
            >
              <Icon className="size-6 shrink-0" strokeWidth={active ? 2.4 : 1.7} aria-hidden />
              <span className={cn("max-lg:sr-only", collapsed && "lg:sr-only")}>{tr(link.label)}</span>
            </Link>
          )
        })}
        <button type="button" onClick={() => setCollapsed((v) => !v)} aria-expanded={!collapsed} title={tr("Menu")} className={cn(ITEM, "mt-auto text-stone-700 max-lg:hidden")}>
          <Menu className="size-6 shrink-0" strokeWidth={1.7} aria-hidden />
          <span className={cn(collapsed && "sr-only")}>{tr("Menu")}</span>
        </button>
      </nav>

      <div className={cn("min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10", collapsed ? "lg:ml-[4.75rem]" : "lg:ml-60")}>
        <div className="mx-auto w-full max-w-[1100px]">
            {/* Page Header */}
            {title && <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="mb-6 flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">
                  {tr("Dashboard")}
                </p>
                <h1 className="font-playfair text-4xl text-gray-900">{tr(title)}</h1>
                {description && (
                  <p className="mt-2 text-base text-gray-500">{tr(description)}</p>
                )}
              </div>

              {actions}
            </motion.div>}

            {/* Page transition */}
            <AnimatePresence mode="wait">
              <motion.section
                key={pathname}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-8"
              >
                {children}
              </motion.section>
            </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
