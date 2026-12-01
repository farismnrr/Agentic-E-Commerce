"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Trash2,
  CreditCard,
  CheckCircle2,
  Download,
  Lock,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import { openMidtransSnap } from "@/lib/midtrans-snap";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

export function CartCheckoutDrawer() {
  const {
    user,
    cart,
    cartSubtotal,
    removeFromCart,
    checkout,
    refreshLibrary,
    isCartOpen,
    setIsCartOpen,
  } = useStore();

  const [step, setStep] = useState<"cart" | "auth-gate" | "pending" | "settled">("cart");
  const [couponCode, setCouponCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<{
    orderId: string;
    totalIdr: number;
    snapToken: string | null;
    redirectUrl: string | null;
    items: typeof cart;
  } | null>(null);

  const handleOpenChange = (open: boolean) => {
    setIsCartOpen(open);
    if (!open && step !== "cart") {
      setStep("cart");
      setErrorMsg(null);
    }
  };

  const syncOrder = async (orderId: string, notifyIfSettled: boolean) => {
    const syncRes = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/sync`, {
      method: "POST",
    });
    if (!syncRes.ok) {
      toast.error(await readApiError(syncRes, "Unable to verify payment status."));
      return;
    }
    const syncData = (await syncRes.json()) as { status: string };
    await refreshLibrary();
    if (notifyIfSettled && syncData.status === "Settled") {
      toast.success("Payment received! Your PDF is unlocked in My Library.");
    }
  };

  const handleProceedToCheckout = async () => {
    setErrorMsg(null);
    if (!user) {
      setStep("auth-gate");
      return;
    }

    setSubmitting(true);
    try {
      const snapshot = [...cart];
      const res = await checkout(couponCode);
      setOrderResult({
        orderId: res.orderId,
        totalIdr: res.totalIdr,
        snapToken: res.snapToken,
        redirectUrl: res.redirectUrl,
        items: snapshot,
      });
      if (res.status === "Settled") {
        setStep("settled");
        toast.success("Order completed!");
      } else {
        setStep("pending");
        setIsCartOpen(false);
        openMidtransSnap({
          snapToken: res.snapToken,
          redirectUrl: res.redirectUrl,
          onSuccess: async () => {
            await syncOrder(res.orderId, true);
          },
          onPending: () => {
            toast.info("Payment pending. You can resume anytime from My Library → Order History.");
          },
          onError: (msg) => {
            toast.error(msg);
          },
          onClose: async () => {
            await syncOrder(res.orderId, true);
            toast.info("Payment popup closed. Resume anytime from My Library → Order History.");
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Checkout failed.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={isCartOpen} onOpenChange={handleOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="px-5 py-4 text-left">
          <SheetTitle className="text-lg font-semibold">
            {step === "cart" && "Your Score Cart"}
            {step === "auth-gate" && "Account Required for Checkout"}
            {step === "pending" && "Complete Payment"}
            {step === "settled" && "Order Complete"}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {step === "cart" && "Instant PDF download after payment"}
            {step === "auth-gate" && "Guests can build a cart; register or sign in to pay"}
            {step === "pending" && "Continue on Midtrans Snap to unlock your PDFs"}
            {step === "settled" && "Your scores are ready in My Library"}
          </SheetDescription>
        </SheetHeader>

        <Separator />

        <ScrollArea className="flex-1 p-5">
          {errorMsg && (
            <div className="mb-4 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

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
                    const unitPrice = item.score.isFree ? 0 : item.score.priceIdr;
                    return (
                      <div
                        key={item.score.id}
                        className="flex items-start justify-between gap-3 rounded-xl bg-muted p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.score.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Full PDF Edition · {item.score.pages} pages
                          </p>
                          <p className="mt-1 text-xs font-semibold text-foreground tabular-nums">
                            {formatIdr(unitPrice * item.quantity)}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeFromCart(item.score.id)}
                          aria-label={`Remove ${item.score.title}`}
                          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}

                  <div className="pt-2">
                    <Input
                      placeholder="Discount code (optional, e.g. WELCOME15)"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {step === "auth-gate" && (
            <div className="space-y-4 py-4">
              <div className="rounded-2xl bg-muted p-6 text-center">
                <Lock className="mx-auto h-8 w-8 text-primary" />
                <h3 className="mt-3 text-lg font-semibold text-foreground">
                  Sign in to complete checkout
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Your purchased PDFs are saved permanently inside your Solstave account.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                <Button asChild size="lg" className="rounded-xl">
                  <Link href="/login?checkout=1" onClick={() => setIsCartOpen(false)}>
                    Sign In to Existing Account
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="rounded-xl">
                  <Link href="/register?checkout=1" onClick={() => setIsCartOpen(false)}>
                    Create Customer Account
                  </Link>
                </Button>
              </div>
            </div>
          )}

          {step === "pending" && orderResult && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-muted p-5 text-center">
                <p className="text-xs font-medium text-primary tabular-nums">
                  Order {orderResult.orderId}
                </p>
                <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                  {formatIdr(orderResult.totalIdr)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your payment link is ready. Once settled, your PDFs unlock automatically in My
                  Library and arrive by email.
                </p>
              </div>

              {(orderResult.snapToken || orderResult.redirectUrl) && (
                <Button
                  size="lg"
                  className="w-full rounded-xl"
                  onClick={() => {
                    setIsCartOpen(false);
                    openMidtransSnap({
                      snapToken: orderResult.snapToken,
                      redirectUrl: orderResult.redirectUrl,
                      onSuccess: async () => {
                        await syncOrder(orderResult.orderId, true);
                      },
                      onPending: () => {
                        toast.info("Payment pending. You can resume anytime from Order History.");
                      },
                      onError: (msg) => {
                        toast.error(msg);
                      },
                    });
                  }}
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Pay Now</span>
                </Button>
              )}

              <Button asChild variant="outline" className="w-full rounded-xl">
                <Link href="/library?section=orders" onClick={() => setIsCartOpen(false)}>
                  Track Order in My Library
                </Link>
              </Button>
            </div>
          )}

          {step === "settled" && orderResult && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-muted p-5 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-primary" />
                <p className="mt-2 text-xl font-semibold text-foreground">Order Confirmed</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your scores are saved in My Library and ready to download.
                </p>
              </div>

              <div className="space-y-2.5">
                {orderResult.items.map((item) => (
                  <div
                    key={`${item.score.id}-${item.license}`}
                    className="flex items-center justify-between rounded-xl bg-muted p-3"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {item.score.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.score.catalogNo}.pdf · {item.score.pages} pages
                      </p>
                    </div>
                    <Button asChild size="sm" className="h-8 shrink-0 text-xs">
                      <a href={`/api/scores/${encodeURIComponent(item.score.id)}/download`}>
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </a>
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
                onClick={() => void handleProceedToCheckout()}
                disabled={submitting}
                className="mt-4 w-full rounded-xl"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? "Creating Order..."
                    : user
                      ? "Proceed to Payment"
                      : "Continue to Checkout"}
                </span>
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
      </SheetContent>
    </Sheet>
  );
}
