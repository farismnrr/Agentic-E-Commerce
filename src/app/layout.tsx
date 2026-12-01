import type { Metadata } from "next";
import Script from "next/script";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { AgentationProvider } from "@/components/AgentationProvider";
import { Toaster } from "@/components/ui/sonner";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solstave | Digital Sheet Music & Critical Editions",
  description:
    "Printable digital sheet music, audio previews, and a music assistant for pianists, ensembles, and contemporary musicians.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const midtransSnapUrl = process.env.NEXT_PUBLIC_MIDTRANS_SNAP_URL?.trim();
  const midtransClientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY?.trim();

  return (
    <html lang="en" className={instrumentSans.variable} suppressHydrationWarning>
      <body
        className="font-sans antialiased bg-background text-foreground min-h-screen"
        suppressHydrationWarning
      >
        <StoreProvider>{children}</StoreProvider>
        <Toaster position="top-right" richColors closeButton />
        <AgentationProvider />
        {midtransSnapUrl && midtransClientKey && (
          <Script
            src={midtransSnapUrl}
            data-client-key={midtransClientKey}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
