"use client";

import { ReactNode } from "react";
import { LazyMotion } from "framer-motion";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { ErrorBoundary } from "@/components/error-boundary";
import { AuthProvider } from "@/components/auth/auth-provider";
import { Appearance } from "@/components/appearance";
import { I18nSync } from "@/components/i18n/i18n-sync";

// Every component imports framer-motion's lightweight `m` (aliased as `motion`);
// the animation engine loads in a separate chunk after hydration.
const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return (
    <ErrorBoundary>
      <ThemeProvider
        attribute="class"
        defaultTheme="light"     
        enableSystem={false}      
        disableTransitionOnChange
      >
        <AuthProvider>
          <I18nSync />
          <Appearance>
            <LazyMotion features={loadMotionFeatures}>
              {children}
              <Toaster />
            </LazyMotion>
          </Appearance>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
