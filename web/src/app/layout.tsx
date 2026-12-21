import type { Metadata } from "next";
import { Inter } from "next/font/google";
import MotionRoot from "@/components/MotionRoot";
import Shell from "@/components/Shell";
import VeilleProvider from "@/components/VeilleProvider";
import { getDataset } from "@/lib/data";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Veille · votre briefing marchés publics",
  description: "Chaque matin, les appels d’offres publics qui valent la peine pour votre entreprise, lus et expliqués.",
  other: { google: "notranslate" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" translate="no" className={`${inter.variable} notranslate h-full`}>
      <body className="min-h-full">
        <MotionRoot>
          <VeilleProvider data={getDataset()}>
            <Shell>{children}</Shell>
          </VeilleProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
