"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Trash2, CreditCard, CheckCircle2, Download, ShieldCheck, Lock, UserPlus } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { LICENSE_MULTIPLIERS, formatIdr, type ScoreEdition } from "@/data/mock-scores";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export function CartCheckoutDrawer() {
  const {
    user,
    cart,
    cartSubtotal,
    removeFromCart,
    completeOrder,
    isCartOpen,
    setIsCartOpen,
  } = useStore();

  const [step, setStep] = useState<"cart" | "auth-gate" | "snap" | "settled">("cart");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bca" | "gopay" | "card">("qris");
  const [purchasedScores, setPurchasedScores] = useState<ScoreEdition[]>([]);

  const handleOpenChange = (open: boolean) => {
    setIsCartOpen(open);
    if (!open && (step === "settled" || step === "auth-gate")) setStep("cart");
  };

  const handleProceedToCheckout = () => {
    if (!user) {
      setStep("auth-gate");
      return;
    }
    setStep("snap");
  };

  const handleSimulateSettlement = () => {
    const methodLabel =
      paymentMethod === "qris"
        ? "QRIS"
        : paymentMethod === "bca"
          ? "BCA Virtual Account"
          : paymentMethod === "gopay"
            ? "GoPay"
            : "Card";
    setPurchasedScores(cart.map((c) => c.score));
    completeOrder(methodLabel);
    setStep("settled");
  };

  return (
    <Sheet open={isCartOpen} onOpenChange={handleOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="px-5 py-4 text-left">
          <SheetTitle className="text-lg font-semibold">
            {step === "cart" && "Your Score Cart"}
            {step === "auth-gate" && "Account Required for Checkout"}
            {step === "snap" && "Checkout"}
            {step === "settled" && "Order Complete"}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {step === "cart" && "Instant PDF download after payment"}
            {step === "auth-gate" && "Guests can build a cart; register or sign in to pay"}
            {step === "snap" && "Choose your payment method"}
            {step === "settled" && "Your scores are ready in My Library"}
          </SheetDescription>
        </SheetHeader>

        <Separator />

        <ScrollArea className="flex-1 p-5">
          {step === "cart" && (
            <>
              {cart.length === 0 ? (
                <div className="rounded-2xl bg-muted p-8 text-center">
                  <p className="text-lg font-medium text-foreground">Your cart is empty</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Browse the catalog or ask the Music Assistant for recommendations.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => {
                    const unitPrice = Math.round(
                      item.score.priceIdr * LICENSE_MULTIPLIERS[item.license].multiplier
                    );
                    return (
                      <div
                        key={`${item.score.id}-${item.license}`}
                        className="flex gap-3 rounded-xl bg-muted p-3"
                      >
                        <img
                          src={item.score.coverImage}
                          alt={item.score.title}
                          className="h-16 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.score.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {LICENSE_MULTIPLIERS[item.license].label}, Qty {item.quantity}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-primary tabular-nums">
                            {formatIdr(unitPrice * item.quantity)}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeFromCart(item.score.id, item.license)}
                          aria-label={`Remove ${item.score.title}`}
                          className="h-8 w-8 self-start text-muted-foreground"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === "auth-gate" && (
            <div className="space-y-4 rounded-2xl bg-muted p-6 text-center">
              <Lock className="mx-auto h-9 w-9 text-primary" />
              <div>
                <p className="text-lg font-semibold text-foreground">
                  Sign in or register to check out
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Your cart ({cart.length} {cart.length === 1 ? "edition" : "editions"}) is saved.
                  Create a Solstave account so your purchased PDFs stay permanently accessible in
                  your Library.
                </p>
              </div>
              <div className="space-y-2 pt-2">
                <Button asChild size="lg" className="w-full rounded-xl">
                  <Link href="/register?checkout=1" onClick={() => setIsCartOpen(false)}>
                    <UserPlus className="h-4 w-4" />
                    <span>Create Account & Checkout</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full rounded-xl">
                  <Link href="/login?checkout=1" onClick={() => setIsCartOpen(false)}>
                    <span>Sign In to Existing Account</span>
                  </Link>
                </Button>
              </div>
            </div>
          )}

          {step === "snap" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-muted p-4">
                <p className="text-xs text-muted-foreground">Total Payable</p>
                <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                  {formatIdr(cartSubtotal)}
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-foreground">Choose Payment Method</p>
                <div className="space-y-2">
                  {[
                    { id: "qris", label: "QRIS (Instant)", sub: "GoPay, OVO, Dana, ShopeePay" },
                    { id: "bca", label: "BCA Virtual Account", sub: "Automatic verification" },
                    { id: "gopay", label: "GoPay", sub: "1-tap wallet confirmation" },
                    { id: "card", label: "Credit / Debit Card", sub: "Visa, Mastercard, JCB" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                      className={`flex w-full items-center justify-between rounded-xl p-3 text-left transition-colors cursor-pointer ${
                        paymentMethod === m.id
                          ? "bg-secondary ring-1 ring-primary"
                          : "bg-muted hover:bg-secondary/70"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-foreground">{m.label}</p>
                        <p className="text-[11px] text-muted-foreground">{m.sub}</p>
                      </div>
                      <span
                        className={`h-4 w-4 rounded-full border ${
                          paymentMethod === m.id ? "border-4 border-primary" : "border-border"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === "settled" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-muted p-5 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-primary" />
                <p className="mt-2 text-xl font-semibold text-foreground">
                  Payment Confirmed
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your scores are saved in My Library and ready to download.
                </p>
              </div>

              <div className="space-y-2.5">
                {purchasedScores.map((score) => (
                  <div
                    key={score.id}
                    className="flex items-center justify-between rounded-xl bg-muted p-3"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {score.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {score.catalogNo}.pdf, {score.pages} pages
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => alert(`Mock download started: ${score.catalogNo}.pdf`)}
                      className="h-8 shrink-0 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  </div>
                ))}
              </div>

              <Button asChild variant="outline" className="w-full rounded-xl">
                <Link href="/library" onClick={() => setIsCartOpen(false)}>
                  Open My Library
                </Link>
              </Button>
            </div>
          )}
        </ScrollArea>

        {step === "cart" && cart.length > 0 && (
          <>
            <Separator />
            <div className="bg-muted/60 p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Subtotal</span>
                <span className="text-lg font-bold text-foreground tabular-nums">
                  {formatIdr(cartSubtotal)}
                </span>
              </div>
              <Button
                size="lg"
                onClick={handleProceedToCheckout}
                className="mt-4 w-full rounded-xl"
              >
                <CreditCard className="h-4 w-4" />
                <span>{user ? "Proceed to Payment" : "Continue to Checkout"}</span>
              </Button>
            </div>
          </>
        )}

        {step === "auth-gate" && (
          <>
            <Separator />
            <div className="bg-muted/60 p-5">
              <Button variant="outline" onClick={() => setStep("cart")} className="w-full rounded-xl">
                Back to Cart
              </Button>
            </div>
          </>
        )}

        {step === "snap" && (
          <>
            <Separator />
            <div className="space-y-2 bg-muted/60 p-5">
              <Button size="lg" onClick={handleSimulateSettlement} className="w-full rounded-xl">
                <ShieldCheck className="h-4 w-4" />
                <span>Complete Payment</span>
              </Button>
              <Button variant="outline" onClick={() => setStep("cart")} className="w-full rounded-xl">
                Back to Cart
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
