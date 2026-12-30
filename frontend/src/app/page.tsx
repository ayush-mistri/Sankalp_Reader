import { Faq } from "@/components/landing/Faq";
import { Features } from "@/components/landing/Features";
import { FinalCta } from "@/components/landing/FinalCta";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingAuthRedirect } from "@/components/landing/LandingAuthRedirect";
import { Navbar } from "@/components/landing/Navbar";
import { Pricing } from "@/components/landing/Pricing";
import { ScrollRevealObserver } from "@/components/landing/ScrollRevealObserver";
import { Shelf } from "@/components/landing/Shelf";

export default function HomePage() {
  return (
    <>
      <LandingAuthRedirect />
      <div className="landing-page-shell min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
        <ScrollRevealObserver />
        <Navbar />
        <main className="flex-1">
          <Hero />
          <Features />
          <HowItWorks />
          <Shelf />
          <Pricing />
          <Faq />
          <FinalCta />
        </main>
        <Footer />
      </div>
    </>
  );
}
