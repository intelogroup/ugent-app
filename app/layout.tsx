import type { Metadata } from "next";
import { Fredoka, Inter } from "next/font/google";
import "./globals.css";
import { ConditionalProviders } from "@/components/ConditionalProviders";
import ConsentBanner from "@/components/ConsentBanner";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

/* Fredoka is the identity/display face ONLY (Ruling 1): page titles, stat
   numerals, plan names, the wordmark. Body and reading text stay Inter.
   Exposed as --font-fredoka; app/globals.css maps it to --font-display. */
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka" });

export const metadata: Metadata = {
  title: "Ugent — A Clear Route Through USMLE Step 1",
  description: "A focused 19-week USMLE Step 1 curriculum with clear study blocks, practice progress, and Clea, your AI study companion.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} ${inter.variable} ${fredoka.variable}`}>
        <ConditionalProviders>
          {children}
        </ConditionalProviders>
        <ConsentBanner />
      </body>
    </html>
  );
}
