"use client";

import type { ReactNode } from "react";
import { m as motion } from "framer-motion";
import { useTr } from "@/lib/i18n"

type DashboardShellProps = {
  /** Leave out on pages that show their own heading. */
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  rightPanel?: ReactNode;
};

/** The page beside the account menu. The menu itself lives in components/layout/account-shell.tsx and stays mounted between pages. */
export function DashboardShell({
  title,
  description,
  actions,
  children,
  rightPanel: _rightPanel,
}: DashboardShellProps) {
  const tr = useTr()
  return (
    <div className="px-4 py-6 font-inter sm:px-6 lg:px-8 lg:py-8 2xl:px-10">
        <div className="mx-auto w-full max-w-[90rem]">
            {/* Page Header */}
            {title && <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="mb-6 flex flex-wrap items-start justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">
                  {tr("Dashboard")}
                </p>
                <h1 className="font-playfair text-3xl text-gray-900 2xl:text-4xl">{tr(title)}</h1>
                {description && (
                  <p className="mt-2 text-base text-gray-500">{tr(description)}</p>
                )}
              </div>

              {actions}
            </motion.div>}

            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              {children}
            </motion.section>
        </div>
    </div>
  );
}
