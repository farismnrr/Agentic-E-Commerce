"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { useStore } from "@/context/StoreContext";

const AiConciergeDrawer = dynamic(
  () => import("@/components/AiConciergeDrawer").then((m) => m.AiConciergeDrawer),
  { ssr: false }
);

const CartCheckoutDrawer = dynamic(
  () => import("@/components/CartCheckoutDrawer").then((m) => m.CartCheckoutDrawer),
  { ssr: false }
);

export function StorefrontDrawers() {
  const { isAiOpen, isCartOpen } = useStore();
  const [aiMounted, setAiMounted] = useState(false);
  const [cartMounted, setCartMounted] = useState(false);

  if (isAiOpen && !aiMounted) {
    setAiMounted(true);
  }
  if (isCartOpen && !cartMounted) {
    setCartMounted(true);
  }

  return (
    <>
      {aiMounted && <AiConciergeDrawer />}
      {cartMounted && <CartCheckoutDrawer />}
    </>
  );
}
