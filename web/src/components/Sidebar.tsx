"use client";

import Link from "@/components/NavLink";
import { usePathname } from "next/navigation";

type Company = { id: string; name: string; sector: string; go: number };

const icon = {
  grid: "M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h6v6h-6v-6z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export default function Sidebar({ companies }: { companies: Company[] }) {
  const path = usePathname().replace(/\/$/, "") || "/";
  const link = (href: string) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${path === href ? "bg-accent-soft font-semibold text-accent" : "text-ink/75 hover:bg-bg"}`;

  return (
    <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-5 lg:pb-6 lg:pt-7">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-sm font-bold text-white">T</span>
        <span className="text-lg font-semibold tracking-tight">TenderWatch</span>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:pb-0">
        <p className="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted lg:block">Menu</p>
        <Link href="/" className={link("/")}>
          <Icon d={icon.grid} /> Dashboard
        </Link>
        <Link href="/evaluation/" className={link("/evaluation")}>
          <Icon d={icon.chart} /> Evaluation
        </Link>
      </nav>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-4 lg:mt-6 lg:block lg:space-y-1">
        <p className="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted lg:block">Companies</p>
        {companies.map((c) => (
          <Link key={c.id} href={`/company/${c.id}/`} className={`${link(`/company/${c.id}`)} min-w-max lg:min-w-0`}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-bg text-xs font-semibold text-ink/70">
              {c.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate leading-tight">{c.name}</span>
              <span className="block truncate text-[11px] font-normal text-muted">{c.sector}</span>
            </span>
            <span className="rounded-full bg-go-soft px-2 py-0.5 text-[11px] font-semibold text-go">{c.go}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-auto hidden p-4 lg:block">
        <div className="rounded-2xl bg-bg p-4 text-xs leading-relaxed text-muted">
          <p className="font-semibold text-ink">Demo mode</p>
          <p className="mt-1">Pre-computed agent output on real BOAMP notices. This site makes no API calls.</p>
        </div>
      </div>
    </aside>
  );
}
