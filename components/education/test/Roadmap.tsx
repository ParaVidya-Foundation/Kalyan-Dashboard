"use client";

import React from "react";
import Link from "next/link";
import { m as motion } from "framer-motion";
import { SECTIONS, STAGES, stageHref } from "@/lib/education/course"
import { useTr } from "@/lib/i18n"

/* -------------------------------- DATA -------------------------------- */

const GRADIENTS = {
  foundation: "from-orange-400 via-amber-300 to-yellow-200",
  analysis: "from-sky-400 via-cyan-300 to-teal-200",
  mastery: "from-violet-400 via-fuchsia-300 to-pink-200",
};
const ROADMAP = SECTIONS.map((s) => ({ ...s, gradient: GRADIENTS[s.id], items: STAGES.filter((x) => x.section === s.id) }));

/* -------------------------------- ANIMATION -------------------------------- */

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.12 },
  },
};

const card = {
  hidden: { opacity: 0, y: 30 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  },
};

/* -------------------------------- COMPONENT -------------------------------- */

const Roadmap: React.FC = () => {
  const tr = useTr()
  return (
    <section className="relative py-20">
      {/* Header */}
      <div className="max-w-4xl mx-auto text-center px-6 mb-20">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-4xl sm:text-5xl font-semibold tracking-tight text-gray-900"
        >
          {tr("Vedic Astrology Roadmap")}
        </motion.h1>
        <p className="mt-4 text-gray-600 text-sm sm:text-base">
          {tr("A structured, traditional yet modern path to mastering Jyotish.")}
        </p>
        <Link href="/education/test/Roadmap/Topic" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">{tr("Take the ten-question quiz")}</Link>
      </div>

      {/* Sections */}
      <div className="max-w-7xl mx-auto px-6 space-y-28">
        {ROADMAP.map((section) => (
          <motion.div
            key={section.id}
            variants={container}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="grid lg:grid-cols-3 gap-14 items-start"
          >
            {/* Section Header */}
            <div className="lg:sticky lg:top-32">
              <div
                className={`w-56 h-56 rounded-full bg-gradient-to-br ${section.gradient} flex flex-col items-center justify-center shadow-xl`}
              >
                <h2 className="text-xl font-semibold text-gray-900">
                  {tr(section.label)}
                </h2>
                <p className="mt-1 text-xs text-gray-700 text-center px-4">
                  {tr(section.subtitle)}
                </p>
              </div>
            </div>

            {/* Cards */}
            <div className="lg:col-span-2 grid sm:grid-cols-2 gap-6">
              {section.items.map((item) => (
                <motion.div key={item.step} variants={card}>
                  <Link href={stageHref(item.id)}>
                    <div className="group cursor-pointer h-full rounded-2xl border border-gray-200 bg-white/70 backdrop-blur-xl p-6 shadow-sm hover:shadow-xl transition-all duration-500 hover:-translate-y-1">
                      <span className="text-xs font-medium text-gray-400">
                        {tr("Step {step}", { step: item.step })}
                      </span>
                      <h3 className="mt-2 text-lg font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors">
                        {tr(item.title)}
                      </h3>
                      <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                        {tr(item.description)}
                      </p>

                      <div className="mt-4 text-sm font-medium text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity">
                        {tr("Explore →")}
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default Roadmap;
