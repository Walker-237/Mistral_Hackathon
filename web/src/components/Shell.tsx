"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Plus } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import Drawer from "./Drawer";
import VeilleOrb from "./VeilleOrb";

const NAV = [
  { href: "/aujourdhui", label: "Aujourd’hui" },
  { href: "/avis", label: "Tous les avis" },
  { href: "/entreprise", label: "Mon entreprise" },
  { href: "/evaluation", label: "Évaluation" },
];
/** The sign-up journey and the landing page get a light header; the app proper gets the pill navigation. */
const JOURNEY = ["/", "/offres", "/paiement", "/bienvenue", "/analyse"];

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Switcher() {
  const { profiles, company, setCompany, hasCompany, demo, exitDemo, paid } = useVeille();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!hasCompany)
    return (
      <Link href="/offres" className="btn-ghost !bg-card/70">
        <Plus size={15} /> Créer ma veille
      </Link>
    );
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="btn-ghost !bg-card/70 !pl-1.5" aria-haspopup="listbox" aria-expanded={open}>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[11px] font-semibold text-on-ink">{initials(company.name)}</span>
        <span className="hidden max-w-[10rem] truncate sm:block">{company.name}</span>
        <ChevronDown size={15} className="text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -4 }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}
              style={{ transformOrigin: "top right" }}
              className="glass absolute right-0 z-40 mt-2 w-72 rounded-[20px] p-1.5"
            >
              <p className="px-3 pb-1 pt-2 text-xs text-muted">{demo ? "Mode démo : entreprises fictives et les vôtres" : "Vos entreprises"}</p>
              {profiles.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setCompany(p.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-card/70"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-card text-xs font-semibold ring-1 ring-line">{initials(p.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{p.custom ? "Analyse en direct" : "Résultats précalculés · " + p.sector}</span>
                  </span>
                  {p.id === company.id && <Check size={16} />}
                </button>
              ))}
              <Link href={paid ? "/bienvenue" : "/offres"} onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-xl border-t border-ink/5 px-3 py-2.5 text-sm text-muted hover:text-ink">
                <Plus size={15} /> Ajouter une entreprise
              </Link>
              {demo && (
                <button
                  onClick={() => {
                    exitDemo();
                    setOpen(false);
                    router.push("/");
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-muted hover:text-ink"
                >
                  Quitter le mode démo
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 pl-2 text-lg font-semibold tracking-tight">
      <VeilleOrb size="sm" />
      Veille
    </Link>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { demo, hasCompany, isCustom, exitDemo } = useVeille();
  const journey = JOURNEY.includes(path);
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-3 sm:px-6">
      <header className="glass sticky top-3 z-40 mb-8 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[28px] px-2.5 py-2 sm:rounded-full">
        <Logo />
        {journey ? (
          <nav className="flex items-center gap-1 text-sm" aria-label="Navigation">
            <Link href="/evaluation" className="rounded-full px-3.5 py-2 text-muted transition-colors hover:text-ink">
              Évaluation
            </Link>
            <Link href="/aujourdhui" className="rounded-full px-3.5 py-2 text-muted transition-colors hover:text-ink">
              Ma veille
            </Link>
          </nav>
        ) : (
          <>
            <nav className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto" aria-label="Navigation principale">
              {NAV.map((n) => {
                const active = path.startsWith(n.href);
                return (
                  <Link key={n.href} href={n.href} className={`relative whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}>
                    {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-accent" transition={{ type: "spring", stiffness: 480, damping: 36 }} />}
                    <span className="relative z-10">{n.label}</span>
                  </Link>
                );
              })}
            </nav>
            <Switcher />
          </>
        )}
      </header>
      {!journey && demo && hasCompany && !isCustom && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-warn-bg px-4 py-2.5 text-sm text-warn-fg">
          <span>
            <b>Mode démo</b> : résultats précalculés sur 5 entreprises fictives, pas une analyse en direct.
          </span>
          <button
            className="underline underline-offset-2"
            onClick={() => {
              exitDemo();
              router.push("/");
            }}
          >
            Quitter
          </button>
        </div>
      )}
      <main>{children}</main>
      <footer className="mt-20 flex items-center justify-center gap-4 text-xs text-muted">
        <span>Veille · démonstration, aucun compte ni paiement réels</span>
        <Link href="/demo" className="underline-offset-2 hover:text-ink hover:underline">
          Mode démo
        </Link>
      </footer>
      <Drawer />
    </div>
  );
}
