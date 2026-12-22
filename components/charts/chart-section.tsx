"use client";

import { m as motion } from "framer-motion";
import { ReactNode } from "react";
import { useTr } from "@/lib/i18n"

interface ChartSectionProps {
  title: string;
  children: ReactNode;
  delay?: number;
}

export function ChartSection({ title, children, delay = 0 }: ChartSectionProps) {
  const tr = useTr()
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5, delay, ease: [0.19, 1, 0.22, 1] }}
      className="mb-10 sm:mb-14 will-change-transform-opacity"
    >
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-4 sm:mb-5 tracking-tight font-['Inter',system-ui,sans-serif]">
        {tr(title)}
      </h2>
      <div className="text-[15px] sm:text-[16px] text-gray-700 leading-relaxed font-['Inter',system-ui,sans-serif] space-y-4 [&>p]:max-w-[80ch] [&>ul]:max-w-[80ch]">
        {children}
      </div>
    </motion.section>
  );
}

