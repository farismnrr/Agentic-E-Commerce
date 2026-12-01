"use client";

declare global {
  interface Window {
    snap?: {
      pay: (
        snapToken: string,
        options?: {
          onSuccess?: (result: unknown) => void;
          onPending?: (result: unknown) => void;
          onError?: (result: unknown) => void;
          onClose?: () => void;
        }
      ) => void;
      show?: () => void;
      hide?: () => void;
    };
  }
}

export function openMidtransSnap(params: {
  snapToken?: string | null;
  redirectUrl?: string | null;
  onSuccess?: () => void | Promise<void>;
  onPending?: () => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}): boolean {
  if (typeof window === "undefined") return false;

  if (!params.snapToken) {
    params.onError?.("Payment token is missing for this order.");
    return false;
  }

  if (!window.snap?.pay) {
    params.onError?.("Midtrans Snap.js is not loaded. Refresh the page and try again.");
    return false;
  }

  window.snap.pay(params.snapToken, {
    onSuccess: () => {
      void params.onSuccess?.();
    },
    onPending: () => {
      params.onPending?.();
    },
    onError: () => {
      params.onError?.("Payment could not be completed. Please try again.");
    },
    onClose: () => {
      params.onClose?.();
    },
  });
  return true;
}
