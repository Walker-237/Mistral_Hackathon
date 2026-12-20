import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import { getProfiles, getStats } from "@/lib/data";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "TenderWatch",
  description: "An AI agent that reads French public tenders and tells an SME which ones to answer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const companies = getProfiles().map((p) => ({ id: p.id, name: p.name, sector: p.sector, go: getStats(p.id).go }));
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full lg:grid lg:grid-cols-[288px_minmax(0,1fr)]">
        <Sidebar companies={companies} />
        <main className="min-w-0 px-5 py-6 lg:px-10 lg:py-9">{children}</main>
      </body>
    </html>
  );
}
