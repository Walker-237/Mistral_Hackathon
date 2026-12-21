"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FlaskConical } from "lucide-react";
import SimBanner from "./SimBanner";
import { useVeille } from "./VeilleProvider";
import { PLANS } from "./Plans";

export default function Checkout() {
  const router = useRouter();
  const { plan, paid, markPaid, company, isCustom } = useVeille();
  const [phase, setPhase] = useState<"idle" | "processing" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const p = PLANS.find((x) => x.id === plan);
  if (!p) {
    return (
      <div className="mx-auto max-w-md text-center">
        <p className="text-muted">Choisissez d’abord une offre.</p>
        <Link href="/offres" className="btn mt-4">
          Voir les offres
        </Link>
      </div>
    );
  }
  const done = phase === "done" || (paid && phase === "idle");

  function pay() {
    setPhase("processing");
    timer.current = setTimeout(() => {
      markPaid();
      setPhase("done");
    }, 1500);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SimBanner>Paiement simulé : carte de test préremplie, rien n’est débité.</SimBanner>
      <h1 className="text-center text-[34px] font-light tracking-tight sm:text-[42px]">Récapitulatif</h1>
      <div className="mt-8 grid gap-4 md:grid-cols-[1fr_1.1fr]">
        <section className="card p-6">
          <p className="text-sm text-muted">Votre offre</p>
          <p className="mt-1 text-2xl font-light">{p.name}</p>
          <ul className="mt-4 space-y-1.5 text-sm text-muted">
            {p.features.map((f) => (
              <li key={f}>· {f}</li>
            ))}
          </ul>
          <div className="mt-6 flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-sm text-muted">Total</span>
            <span className="whitespace-nowrap text-2xl font-light">
              {p.price}&nbsp;€ <span className="text-sm text-muted">{p.price ? "/ mois" : ""}</span>
            </span>
          </div>
        </section>

        <section className="card relative flex min-h-[270px] flex-col items-center justify-center overflow-hidden p-6 text-center">
          <AnimatePresence mode="wait" initial={false}>
            {!done ? (
              <motion.div key="pay" exit={{ opacity: 0, scale: 0.96 }} className="w-full">
                <div className="mx-auto flex w-fit items-center gap-2 rounded-full bg-warn-bg px-3 py-1.5 text-xs text-warn-fg">
                  <FlaskConical size={13} /> Simulation
                </div>
                <p className="mx-auto mt-3 max-w-xs text-xs text-muted">Carte de test préremplie : rien n’est saisi, envoyé ni enregistré.</p>
                <div className="mx-auto mt-4 grid max-w-xs gap-2 text-left text-sm">
                  <input type="text" readOnly tabIndex={-1} aria-label="Nom sur la carte (simulation)" value={isCustom ? company.name : "Entreprise fictive"} />
                  <input type="text" readOnly tabIndex={-1} aria-label="Numéro de carte de test" value="4242 4242 4242 4242" className="tabular-nums" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" readOnly tabIndex={-1} aria-label="Expiration (simulation)" value="12 / 30" />
                    <input type="text" readOnly tabIndex={-1} aria-label="Cryptogramme (simulation)" value="123" />
                  </div>
                </div>
                <button className="btn mt-6 w-full !py-3 !text-base" onClick={pay} disabled={phase === "processing"}>
                  {phase === "processing" ? (
                    <>
                      <motion.span className="inline-block h-4 w-4 rounded-full border-2 border-on-ink/30 border-t-on-ink" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} />
                      Traitement…
                    </>
                  ) : (
                    "Payer (simulation)"
                  )}
                </button>
              </motion.div>
            ) : (
              <motion.div key="ok" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} className="w-full">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.1 }}
                  className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-accent-tint"
                  data-testid="success"
                >
                  <svg viewBox="0 0 24 24" className="h-8 w-8 text-accent-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.3 }} />
                  </svg>
                </motion.div>
                <p className="mt-4 rounded-xl bg-accent-tint px-3 py-2 text-sm font-medium text-ink">Paiement simulé, aucune carte débitée</p>
                <button className="btn mt-5 w-full !py-3 !text-base" onClick={() => router.push("/analyse")}>
                  Lancer l’analyse
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}
