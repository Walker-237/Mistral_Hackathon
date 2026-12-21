"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import Drawer from "./Drawer";

const NAV = [
  { href: "/", label: "Aujourd’hui" },
  { href: "/avis", label: "Tous les avis" },
  { href: "/entreprise", label: "Mon entreprise" },
  { href: "/evaluation", label: "Évaluation" },
];

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Switcher() {
  const { profiles, company, setCompany } = useVeille();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="btn-ghost !pl-1.5" aria-haspopup="listbox" aria-expanded={open}>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{initials(company.name)}</span>
        <span className="hidden max-w-[10rem] truncate sm:block">{company.name}</span>
        <ChevronDown size={15} className="text-muted" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="card fade absolute right-0 z-40 mt-2 w-72 p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.18)]">
            <p className="px-3 pb-1 pt-2 text-xs text-muted">Entreprises exemples</p>
            {profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setCompany(p.id);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-page"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-page text-xs font-semibold">{initials(p.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted">{p.custom ? "Votre entreprise" : p.sector}</span>
                </span>
                {p.id === company.id && <Check size={16} />}
              </button>
            ))}
            <Link href="/bienvenue" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-xl border-t border-line px-3 py-2.5 text-sm text-muted hover:text-ink">
              <Plus size={15} /> Créer ma veille
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const onboarding = path.startsWith("/bienvenue");
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-4 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span className="orb !animate-none !shadow-none" style={{ width: 22, height: 22 }} />
          Veille
        </Link>
        {!onboarding && (
          <nav className="order-last flex w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 sm:order-none sm:w-auto" aria-label="Navigation principale">
            {NAV.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors ${active ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}
        {onboarding ? (
          <Link href="/" className="text-sm text-muted hover:text-ink">
            Passer
          </Link>
        ) : (
          <Switcher />
        )}
      </header>
      <main>{children}</main>
      <Drawer />
    </div>
  );
}
