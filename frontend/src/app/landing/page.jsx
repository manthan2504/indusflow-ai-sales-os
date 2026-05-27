"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/landing/Navbar";
import HeroSection from "@/components/landing/HeroSection";
import ProblemSection from "@/components/landing/ProblemSection";
import AIDetectionSection from "@/components/landing/AIDetectionSection";
import WorkflowSection from "@/components/landing/WorkflowSection";
import FeatureGrid from "@/components/landing/FeatureGrid";
import CTASection from "@/components/landing/CTASection";
import Footer from "@/components/landing/Footer";
import { useAuth } from "@/contexts/auth-context";
import { useLenis } from "@/hooks/use-lenis";
import { useThemeMode } from "@/hooks/use-theme-mode";

export default function LandingPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { theme, isDark, toggleTheme } = useThemeMode();

  useLenis();

  useEffect(() => {
    if (user?.role === "accountant") {
      router.replace("/invoices");
    }
  }, [router, user?.role]);

  return (
    <main className="landing-shell min-h-screen overflow-x-hidden px-4 pb-16 pt-4 md:px-6">
      <div className={`dot-grid pointer-events-none fixed inset-0 ${isDark ? "opacity-20" : "opacity-[0.3]"}`} />
      <div className={`mesh-bg pointer-events-none fixed inset-0 ${isDark ? "opacity-90" : "opacity-75"}`} />
      {!isDark ? <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.16),transparent_26%,rgba(255,255,255,0.12))]" /> : null}

      <div className="relative z-10 mx-auto max-w-7xl">
        <Navbar theme={theme} isDark={isDark} onToggleTheme={toggleTheme} />
        <HeroSection isDark={isDark} />
        <ProblemSection isDark={isDark} />
        <AIDetectionSection isDark={isDark} />
        <WorkflowSection isDark={isDark} />
        <FeatureGrid isDark={isDark} />
        <CTASection isDark={isDark} />
        <Footer isDark={isDark} />
      </div>
    </main>
  );
}
