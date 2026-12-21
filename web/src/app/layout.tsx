import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Shell from "@/components/Shell";
import VeilleProvider from "@/components/VeilleProvider";
import { getDataset } from "@/lib/data";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Veille · votre briefing marchés publics",
  description: "Chaque matin, les appels d’offres publics qui valent la peine pour votre entreprise, lus et expliqués.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${inter.variable} h-full`}>
      <body className="min-h-full">
        <VeilleProvider data={getDataset()}>
          <Shell>{children}</Shell>
        </VeilleProvider>
      </body>
    </html>
  );
}
