"use client";
import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Check, Circle, Quote, X } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import { ConfidenceChip, Deadline, StatusBadge } from "./Badges";
import { docCovered } from "@/lib/docs";
import { daysBetween, fmtDate, fmtEur, PURCHASE_LABEL } from "@/lib/format";

export default function Drawer() {
  const { open: t, openTender, docs, refDate, company } = useVeille();

  useEffect(() => {
    if (!t) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openTender(null);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [t, openTender]);

  const days = t?.deadline ? daysBetween(refDate, t.deadline) : null;

  return (
    <AnimatePresence>
      {t && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Dossier de l’appel d’offres">
          <motion.div className="absolute inset-0 bg-black/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => openTender(null)} />
          <motion.aside
            initial={{ x: 90, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 70, opacity: 0, transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="glass absolute right-1 top-1 bottom-1 flex w-[calc(100%-0.5rem)] max-w-[560px] flex-col overflow-hidden rounded-[24px] !bg-white/80 !backdrop-blur-2xl"
          >
        <div className="flex items-center justify-between border-b border-black/5 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={t.status} />
            <ConfidenceChip level={t.confidence} />
            {t.decidedBy === "rule" && <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">Règle automatique</span>}
          </div>
          <button onClick={() => openTender(null)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-page" aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto px-6 py-6">
          <div>
            <p className="text-sm text-muted">
              {t.buyer}
              {t.dept && ` · ${t.dept}`}
            </p>
            <h2 className="mt-1.5 text-[22px] font-light leading-snug tracking-tight">{t.title}</h2>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Échéance</dt>
                <dd className="mt-0.5">{t.deadline ? <Deadline days={days} date={fmtDate(t.deadline, { day: "numeric", month: "short" })} /> : "n/c"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Montant</dt>
                <dd className="mt-0.5">{fmtEur(t.amountEur)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Type</dt>
                <dd className="mt-0.5">{t.purchaseType ? (PURCHASE_LABEL[t.purchaseType] ?? t.purchaseType) : "n/c"}</dd>
              </div>
            </dl>
          </div>

          {t.statusWhy && (
            <div className="flex gap-3 rounded-2xl bg-warn-bg p-4 text-sm text-warn-fg">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <p>
                <b>GO sous réserve :</b> {t.statusWhy}.
              </p>
            </div>
          )}

          <section>
            <h3 className="mb-3 text-sm font-semibold">Pourquoi {t.decision === "go" ? "ce GO" : "ce NO-GO"}</h3>
            <ul className="space-y-4">
              {t.reasons.map((r, i) => (
                <li key={i} className="text-[15px] leading-relaxed">
                  <p>{r.text}</p>
                  {r.quote && (
                    <blockquote className="mt-2 flex gap-2 rounded-xl border-l-2 border-ink/20 bg-page px-3 py-2.5 text-sm italic text-ink/75">
                      <Quote size={14} className="mt-1 shrink-0 text-muted" />
                      <span>
                        {r.quote}
                        <span className="mt-1 block text-xs not-italic text-muted">
                          {r.source === "profil" ? `Profil de ${company.name}` : "Avis de marché"}
                          {r.unverified && " · citation non vérifiée"}
                        </span>
                      </span>
                    </blockquote>
                  )}
                  {r.source === "rule" && <p className="mt-1 text-xs text-muted">Règle déterministe appliquée avant le modèle.</p>}
                </li>
              ))}
            </ul>
          </section>

          {t.toVerify.length > 0 && (
            <section>
              <h3 className="mb-3 text-sm font-semibold">À vérifier avant de candidater</h3>
              <ul className="space-y-2">
                {t.toVerify.map((v, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-ink/85">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warn-fg" />
                    {v}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {t.checklist.length > 0 && (
            <section>
              <h3 className="mb-1 text-sm font-semibold">Pièces à fournir</h3>
              <p className="mb-3 text-xs text-muted">Cochées quand votre entreprise les a déclarées et qu’elles sont valides.</p>
              <ul className="divide-y divide-line rounded-2xl border border-line">
                {t.checklist.map((c, i) => {
                  const covered = docCovered(c, docs, refDate);
                  return (
                    <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      {covered ? <Check size={16} className="shrink-0 text-go-fg" /> : <Circle size={16} className="shrink-0 text-ink/20" />}
                      <span className={covered ? "text-ink" : ""}>{c}</span>
                      {covered === false && <span className="ml-auto text-xs text-warn-fg">à fournir</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {t.businessUnit && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Équipe concernée</h3>
              <span className="inline-block rounded-full bg-page px-3 py-1.5 text-sm">{t.businessUnit}</span>
            </section>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-black/5 px-6 py-4">
          <span className="text-xs text-muted">Avis n° {t.id}</span>
          {t.url && (
            <a href={t.url} target="_blank" rel="noreferrer" className="btn">
              Voir l’avis sur le BOAMP <ArrowUpRight size={15} />
            </a>
          )}
        </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
