import React from "react";
import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { BentoCollections } from "@/components/BentoCollections";
import { CatalogSection } from "@/components/CatalogSection";
import { AudioCompanionDock } from "@/components/AudioCompanionDock";
import { FloatingAiButton } from "@/components/FloatingAiButton";
import { ScoreDetailModal } from "@/components/ScoreDetailModal";
import { AiConciergeDrawer } from "@/components/AiConciergeDrawer";
import { CartCheckoutDrawer } from "@/components/CartCheckoutDrawer";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        <HeroSection />
        <BentoCollections />
        <CatalogSection />
      </main>
      <footer className="border-t border-border bg-card py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>Solstave Digital Sheet Music House</p>
          <p>Digital Sheet Music, Instant PDF Downloads, Secure Checkout</p>
        </div>
      </footer>

      <AudioCompanionDock />
      <FloatingAiButton />
      <ScoreDetailModal />
      <AiConciergeDrawer />
      <CartCheckoutDrawer />
    </div>
  );
}
