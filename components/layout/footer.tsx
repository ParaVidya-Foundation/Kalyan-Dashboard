"use client";

import Link from "next/link";
import { CookieChoicesButton } from "@/components/tracking/tracking";
import Image from "next/image";
import { m as motion, useMotionValue, useReducedMotionConfig, useSpring, useTransform } from "framer-motion";
import { useAmbient, type Ambient } from "./ambient";
import { useEffect, useRef } from "react";
import {
  Facebook,
  Twitter,
  Instagram,
  Linkedin,
  Youtube,
  Mail,
  Phone,
  MapPin,
  HeartHandshake,
  FileText,
  Store,
  GraduationCap,
  Home,
  Send,
} from "lucide-react";
import { GeistSans } from "geist/font/sans";
import { Tx, useTr } from "@/lib/i18n"

const containerVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.15,
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

/* The background's slow motion. Position eases from step to step; less motion keeps the change of light only. */
const AMBIENT: Ambient[] = [{ frames: { backgroundPosition: ["0% 0%", "100% 100%", "0% 0%"] }, seconds: 30 }];
const drift = (x: number[], opacity: number[], seconds: number): Ambient[] => [
  { frames: { opacity }, seconds, easing: "ease-in-out" },
  { frames: { transform: x.map((v) => `translateX(${v}px)`), easing: "ease-in-out" }, seconds },
];
const LEFT = drift([0, 20, -10, 0], [0.2, 0.4, 0.3, 0.2], 20);
const RIGHT = drift([0, -15, 10, 0], [0.15, 0.35, 0.25, 0.15], 24);
const LEFT_STILL = LEFT.slice(0, 1);
const RIGHT_STILL = RIGHT.slice(0, 1);

export function Footer() {
  const tr = useTr()
  const currentYear = new Date().getFullYear();
  const footerRef = useRef<HTMLElement | null>(null);
  const still = useReducedMotionConfig();
  const ambientRef = useRef<HTMLDivElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  useAmbient(ambientRef, AMBIENT);
  useAmbient(leftRef, still ? LEFT_STILL : LEFT);
  useAmbient(rightRef, still ? RIGHT_STILL : RIGHT);

  // Cursor tracking
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // radial gradient size (large to fill space without popping)
  const RADIUS = 600;

  // Smooth spring for cursor following
  const cursorX = useSpring(mouseX, { damping: 25, stiffness: 200 });
  const cursorY = useSpring(mouseY, { damping: 25, stiffness: 200 });

  // Gradient center follows pointer precisely
  const gradientX = useTransform(cursorX, (v) => v - RADIUS);
  const gradientY = useTransform(cursorY, (v) => v - RADIUS);

  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) return;

    const handleMove = (e: MouseEvent | PointerEvent) => {
      const rect = footer.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    };

    const handleLeave = () => {
      mouseX.set(-2000);
      mouseY.set(-2000);
    };

    footer.addEventListener("pointermove", handleMove, { passive: true });
    footer.addEventListener("mousemove", handleMove, { passive: true });
    footer.addEventListener("pointerleave", handleLeave, { passive: true });
    footer.addEventListener("mouseleave", handleLeave, { passive: true });

    return () => {
      footer.removeEventListener("pointermove", handleMove);
      footer.removeEventListener("mousemove", handleMove);
      footer.removeEventListener("pointerleave", handleLeave);
      footer.removeEventListener("mouseleave", handleLeave);
    };
  }, [mouseX, mouseY]);

  return (
    <footer
      ref={footerRef}
      className={`${GeistSans.className} relative bg-white border-t border-gray-100 overflow-hidden`}
    >
      {/* --- Ambient background layer --- */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-b from-amber-50/30 via-transparent to-white" />

        {/* Smooth GPU-animated background */}
        <div ref={ambientRef} className="absolute inset-0 opacity-10 footer-ambient-bg" />

        {/* --- Cursor-following radial glow (fixed) --- */}
        <motion.div
          className="pointer-events-none absolute"
          style={{
            width: RADIUS * 2,
            height: RADIUS * 2,
            background:
              "radial-gradient(circle 600px at center, rgba(255,244,194,0.10) 0%, transparent 70%)",
            x: gradientX,
            y: gradientY,
            willChange: "transform",
          }}
        />

        {/* Depth Orbs */}
        <div ref={leftRef} className="absolute -bottom-32 -left-24 h-72 w-72 rounded-full bg-amber-300/10 blur-3xl" />
        <div ref={rightRef} className="absolute -top-32 right-0 h-64 w-64 rounded-full bg-amber-500/8 blur-3xl" />
      </div>

      {/* --- Content --- */}
      <div className="relative max-w-[96rem] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <motion.div
          variants={containerVariants as any} 
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-140px" }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12 lg:gap-10"
        >
          {/* Brand */}
          <motion.div variants={itemVariants as any} className="lg:col-span-2">
            <Link href="/" className="inline-flex items-center gap-3 mb-6 group">
              <motion.div
                whileHover={{ scale: 1.05, rotate: 4 }}
                whileTap={{ scale: 0.96 }}
                className="relative"
              >
                <div className="relative h-11 w-11 rounded-2xl flex items-center justify-center overflow-hidden">
                  <Image
                    src="/Logo/Logo.svg"
                    alt={tr("Kalyan Logo")}
                    width={32}
                    height={32}
                    priority
                    className="object-contain"
                  />
                </div>
              </motion.div>
              <span className="text-2xl font-semibold tracking-tight text-gray-900 group-hover:text-[#FFF000] transition-colors duration-300">
                {tr("Kalyan")}
              </span>
            </Link>

            <p className="text-gray-600 text-sm leading-relaxed max-w-md mb-6">
              <Tx
                k="AI-enabled Vedic astrology & research platform. Generate precise Kundlis, explore spiritual analytics, and discover insights blending {ancient} with {modern}."
                v={{ ancient: <span className="font-medium text-[#FFF000]">{tr("ancient wisdom")}</span>, modern: <span className="font-medium text-[#FFF000]">{tr("modern intelligence")}</span> }}
              />
            </p>

            <div className="flex items-center gap-3">
              {[
                { icon: Facebook, href: "#", label: "Facebook" },
                { icon: Twitter, href: "#", label: "Twitter" },
                { icon: Instagram, href: "#", label: "Instagram" },
                { icon: Linkedin, href: "#", label: "LinkedIn" },
                { icon: Youtube, href: "#", label: "YouTube" },
              ].map((social) => (
                <motion.a
                  key={social.label}
                  href={social.href}
                  whileHover={{ scale: 1.12, y: -2 }}
                  whileTap={{ scale: 0.92 }}
                  className="group relative p-2.5 rounded-xl bg-gray-50/80 backdrop-blur-sm
                    border border-gray-100 hover:bg-[#FFF000] hover:border-[#FFF000] transition-all duration-300"
                >
                  <social.icon className="h-4 w-4 text-gray-600 group-hover:text-gray-900 transition-colors" />
                </motion.a>
              ))}
            </div>
          </motion.div>

          {/* Quick Links */}
          <motion.div variants={itemVariants as any}>
            <h3 className="text-xs font-semibold text-gray-900 mb-4 tracking-[0.18em] uppercase">
              {tr("Quick Links")}
            </h3>
            <ul className="space-y-2.5">
              {[
                { href: "/", label: "Home", icon: Home },
                { href: "/match-making", label: "Match Making", icon: HeartHandshake },
                { href: "/research", label: "Research", icon: FileText },
                { href: "/store", label: "Store", icon: Store },
                { href: "/education", label: "Education", icon: GraduationCap },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group flex items-center gap-2 text-sm text-gray-600 hover:text-[#FFF000]"
                  >
                    <link.icon className="h-4 w-4 text-gray-400 group-hover:text-yellow-600" />
                    <span className="relative">{tr(link.label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Ecosystem */}
          <motion.div variants={itemVariants as any}>
            <h3 className="text-xs font-semibold text-gray-900 mb-4 tracking-[0.18em] uppercase">
              {tr("Ecosystem")}
            </h3>

            <ul className="space-y-3 text-sm text-gray-600">
              {/* Research */}
              <li>
                <span className="text-[11px] font-medium text-gray-400 uppercase">
                  {tr("Research")}
                </span>
                <ul className="mt-2 space-y-1.5">
                  {[
                    { href: "/blogs", label: "Blogs" },
                    { href: "/research/research-papers", label: "Papers" },
                    { href: "/research/policies", label: "Editorial policies" },
                    { href: "/research/aiblogs", label: "AI Blogs" },
                  ].map((s) => (
                    <li key={s.href}>
                      <Link href={s.href} className="pl-2 text-xs text-gray-500 hover:text-[#FFF000]">
                        {tr(s.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>

              {/* Store */}
              <li className="pt-2">
                <span className="text-[11px] font-medium text-gray-400 uppercase">
                  {tr("Store")}
                </span>
                <ul className="mt-2 space-y-1.5">
                  {[
                    { href: "https://anandrasa.com", label: "Perfume" },
                    { href: "/store/poster", label: "Posters" },
                    { href: "/store/gems", label: "Gems" },
                    { href: "/store/accessories", label: "Accessories" },
                    { href: "/store/accessories", label: "Bracelets" },
                  ].map((s) => (
                    <li key={s.label}>
                      <Link href={s.href} className="pl-2 text-xs text-gray-500 hover:text-[#FFF000]">
                        {tr(s.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>

              {/* Learning */}
              <li className="pt-2">
                <span className="text-[11px] font-medium text-gray-400 uppercase">
                  {tr("Learning")}
                </span>
                <ul className="mt-2 space-y-1.5">
                  {[
                    { href: "/education/library", label: "Library" },
                    { href: "/education/Books", label: "Books" },
                    { href: "/education/test", label: "Astro Test" },
                  ].map((s) => (
                    <li key={s.href}>
                      <Link href={s.href} className="pl-2 text-xs text-gray-500 hover:text-[#FFF000]">
                        {tr(s.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            </ul>
          </motion.div>

          {/* Contact */}
          <motion.div variants={itemVariants as any} className="lg:col-span-1">
            <h3 className="text-xs font-semibold text-gray-900 mb-4 tracking-[0.18em] uppercase">
              {tr("Contact")}
            </h3>

            <ul className="space-y-2.5 mb-5 text-sm text-gray-600">
              {[
                { icon: Mail, text: "support@kalyan.com", href: "mailto:support@kalyan.com" },
                { icon: Phone, text: "+91-98765-43210", href: "tel:+919876543210" },
                { icon: MapPin, text: "New Delhi, India", href: "#" },
              ].map((c, i) => (
                <li key={i}>
                  <a
                    href={c.href}
                    className="group flex items-start gap-3 hover:text-[#FFF000]"
                  >
                    <c.icon className="h-4 w-4 mt-0.5 text-gray-400 group-hover:text-[#FFF000]" />
                    <span>{tr(c.text)}</span>
                  </a>
                </li>
              ))}
            </ul>

            {/* Newsletter */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold text-gray-900 mb-2 tracking-[0.16em] uppercase">
                {tr("Astro • AI Newsletter")}
              </h4>
              <p className="text-xs text-gray-500 mb-3">
                {tr("Monthly drops on cosmic trends, research updates, and product releases.")}
              </p>

              <form
                onSubmit={(e) => e.preventDefault()}
                className="space-y-2"
              >
                <input
                  type="email"
                  required
                  placeholder={tr("Enter your email")}
                  className="w-full px-4 py-2.5 text-sm rounded-xl border border-gray-200
                    bg-gray-50/80 backdrop-blur-sm focus:ring-2 focus:ring-yellow-400/60
                    placeholder:text-gray-400"
                />

                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.02, y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5
                    text-sm font-medium text-gray-900 bg-linear-to-r from-yellow-300
                    via-yellow-400 to-yellow-500 rounded-xl shadow"
                >
                  {tr("Subscribe")}{" "}<Send className="h-4 w-4" />
                </motion.button>
              </form>
            </div>
          </motion.div>
        </motion.div>

        {/* Bottom bar */}
        <motion.div
          variants={itemVariants as any}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          className="mt-12 pt-6 border-t border-gray-100"
        >
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-xs text-gray-500">
              {tr("© {currentYear} Kalyan. Crafted at the intersection of code & cosmos.", { currentYear })}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <Link href="/privacy" className="text-xs text-gray-500 hover:text-yellow-700">
                {tr("Privacy Policy")}
              </Link>
              <Link href="/terms" className="text-xs text-gray-500 hover:text-yellow-700">
                {tr("Terms of Service")}
              </Link>
              <Link href="/contact" className="text-xs text-gray-500 hover:text-yellow-700">
                {tr("Contact")}
              </Link>
              <CookieChoicesButton className="text-xs text-gray-500 hover:text-yellow-700" />
            </div>
          </div>
        </motion.div>
      </div>

      {/* Thin glowing bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-yellow-400/50 to-transparent" />
    </footer>
  );
}
