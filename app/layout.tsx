import type { Metadata } from "next";
import { Newsreader, Inter } from "next/font/google";
import "./globals.css";
import { ConditionalProviders } from "@/components/ConditionalProviders";
import ConsentBanner from "@/components/ConsentBanner";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

/* Display voice (Deslop Ruling 2 — Clinical Editorial): Newsreader, the
   serif the landing already shipped, is now the product-wide display face —
   identity, headings, and the wordmark. Loaded once here (variable, with
   italics for annotation contexts); app/globals.css maps it to
   --font-display. Fredoka is retired entirely: the rounded face no longer
   appears in headings, data, or the wordmark. Data numerals are tabular
   Inter, never a display face. */
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ugent · A Clear Route Through USMLE Step 1",
  description: "A focused 19-week USMLE Step 1 curriculum with clear study blocks, practice progress, and Clea, your AI study companion.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} ${inter.variable} ${newsreader.variable}`}>
        <ConditionalProviders>
          {children}
        </ConditionalProviders>
        <ConsentBanner />
      </body>
    </html>
  );
}
