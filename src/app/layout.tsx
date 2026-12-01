import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { AgentationProvider } from "@/components/AgentationProvider";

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
  return (
    <html lang="en" className={instrumentSans.variable}>
      <body className="font-sans antialiased bg-background text-foreground min-h-screen">
        <StoreProvider>{children}</StoreProvider>
        <AgentationProvider />
      </body>
    </html>
  );
}
