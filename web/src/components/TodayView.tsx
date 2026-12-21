"use client";
import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { CalendarDays, FileWarning, ListChecks } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import AskVeille from "./AskVeille";
import VeilleOrb from "./VeilleOrb";
import { Deadline, StatusBadge } from "./Badges";
import { docIssues } from "@/lib/docs";
import { daysBetween, fmtDate } from "@/lib/format";

const ITEM = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 260, damping: 26 } } };
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

function WeekStrip() {
  const { tenders, refDate, openTender } = useVeille();
  const upcoming = useMemo(
    () => tenders.filter((t) => t.decision === "go" && t.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!)),
    [tenders],
  );
  if (!upcoming.length) return null;
  const first = new Date(upcoming[0].deadline!.slice(0, 10) + "T00:00:00Z");
  const monday = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * 86_400_000);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const count = (d: Date) => upcoming.filter((t) => t.deadline!.slice(0, 10) === iso(d)).length;

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <CalendarDays size={15} /> Prochaines échéances
      </h2>
      <p className="mt-1 text-xs text-muted">Semaine du {fmtDate(iso(monday), { day: "numeric", month: "long" })}</p>
      <div className="mt-3 grid grid-cols-7 gap-1.5 text-center">
        {days.map((d) => {
          const n = count(d);
          return (
            <div key={iso(d)} className={`rounded-xl py-2 ${n ? "bg-ink text-on-ink" : "bg-page"}`}>
              <div className={`text-[10px] uppercase ${n ? "text-on-ink/60" : "text-muted"}`}>{d.toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" }).slice(0, 3)}</div>
              <div className="text-sm font-medium">{d.getUTCDate()}</div>
              <div className={`mx-auto mt-1 h-1 w-1 rounded-full ${n ? "bg-card" : "bg-transparent"}`} />
            </div>
          );
        })}
      </div>
      <ul className="mt-4 space-y-1">
        {upcoming.slice(0, 4).map((t) => (
          <li key={t.key}>
            <button onClick={() => openTender(t)} className="flex w-full items-start justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-page">
              <span className="min-w-0 text-sm">
                <span className="block truncate">{clip(t.title, 52)}</span>
                <span className="block truncate text-xs text-muted">{t.buyer}</span>
              </span>
              <span className="shrink-0 text-xs">
                <Deadline days={daysBetween(refDate, t.deadline!)} date={fmtDate(t.deadline, { day: "numeric", month: "short" })} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ToVerify() {
  const { tenders, docs, refDate, openTender } = useVeille();
  const issues = docIssues(docs, refDate);
  const shaky = tenders.filter((t) => t.status === "verify").slice(0, 4);
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <ListChecks size={15} /> À vérifier
      </h2>
      {issues.length === 0 && shaky.length === 0 && <p className="mt-3 text-sm text-muted">Rien à signaler.</p>}
      <ul className="mt-3 space-y-2">
        {issues.map((d) => (
          <li key={d.key} className="flex items-start gap-2.5 rounded-xl bg-warn-bg px-3 py-2.5 text-sm text-warn-fg">
            <FileWarning size={16} className="mt-0.5 shrink-0" />
            <span>
              {d.label} : <b>{d.problem}</b>
            </span>
          </li>
        ))}
        {shaky.map((t) => (
          <li key={t.key}>
            <button onClick={() => openTender(t)} className="w-full rounded-xl border border-line px-3 py-2.5 text-left text-sm hover:bg-page">
              <span className="block truncate font-medium">{clip(t.title, 56)}</span>
              <span className="block text-xs text-muted">Avis {t.id} · {t.statusWhy}</span>
            </button>
          </li>
        ))}
      </ul>
      <Link href="/entreprise" className="mt-3 inline-block text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
        Mettre à jour mes documents
      </Link>
    </section>
  );
}

export default function TodayView() {
  const { company, tenders, stats, refDate, isCustom, result, openTender } = useVeille();
  const picks = tenders.filter((t) => t.decision === "go");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <motion.div className="space-y-5" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }}>
        <motion.section variants={ITEM} className="card p-7 sm:p-9">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <VeilleOrb size="md" interactive foundKey={picks.length > 0 ? 1 : 0} />
            <div className="min-w-0">
              <p className="text-sm text-muted">Données au {fmtDate(refDate, { day: "numeric", month: "long", year: "numeric" })}</p>
              <h1 className="mt-1 text-[34px] font-light leading-tight tracking-tight sm:text-[40px]">Bonjour {company.name}</h1>
              {isCustom && !result ? (
                <p className="mt-2 text-lg text-muted">Votre veille est configurée.</p>
              ) : (
                <p className="mt-1 text-[22px] font-light tracking-tight text-ink/80">
                  {picks.length} appel{picks.length > 1 ? "s" : ""} d’offres pour vous aujourd’hui
                </p>
              )}
            </div>
          </div>
          {(!isCustom || result) && (
            <p className="mt-6 border-t border-line pt-5 text-[15px] text-muted">
              J’ai lu <b className="font-medium text-ink">{stats.scanned}</b> avis. <b className="font-medium text-ink">{stats.keywordMatches}</b> {isCustom ? "correspondaient à votre métier (codes ou mots-clés)." : "contenaient vos mots-clés."}{" "}
              <b className="font-medium text-ink">{picks.length}</b> valent la peine.
            </p>
          )}
        </motion.section>

        {isCustom && result && (
          <motion.p variants={ITEM} className="px-2 text-xs leading-relaxed text-muted">
            Analyse en direct du {fmtDate(result.at, { day: "numeric", month: "long" })} : {stats.scanned.toLocaleString("fr-FR")} avis BOAMP des 7 derniers jours lus, {(stats.scanned - stats.prefiltered).toLocaleString("fr-FR")} ont passé le pré-filtre, les {stats.analysed} plus pertinents ont été jugés par l’agent.
            {result.partial && " L’analyse s’est arrêtée avant la fin (limite de temps ou d’erreur) : seuls ces avis ont été jugés."}
          </motion.p>
        )}

        {isCustom && tenders.length === 0 && (
          <motion.section variants={ITEM} className="card p-7 text-[15px] leading-relaxed">
            <h2 className="text-lg font-medium">Aucun avis analysé pour votre profil</h2>
            <p className="mt-2 text-muted">Aucun des {stats.scanned.toLocaleString("fr-FR")} avis lus ne passe le pré-filtre (code CPV, zone, délai) pour ce profil. Élargissez vos services ou votre zone, puis relancez l’analyse.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/analyse" className="btn">Relancer l’analyse</Link>
              <Link href="/entreprise" className="btn-ghost">Voir mon profil</Link>
            </div>
          </motion.section>
        )}

        {picks.map((t) => (
          <motion.article key={t.key} variants={ITEM} className="card p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm text-muted">
                {t.buyer}
                {t.dept && ` · ${t.dept}`}
              </p>
              <StatusBadge status={t.status} />
            </div>
            <h2 className="mt-3 text-[22px] font-light leading-snug tracking-tight sm:text-2xl">{t.title}</h2>
            {t.reasons[0] && <p className="mt-3 text-[15px] leading-relaxed text-ink/75">{clip(t.reasons[0].text, 190)}</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Échéance : {t.deadline ? <Deadline days={daysBetween(refDate, t.deadline)} date={fmtDate(t.deadline, { day: "numeric", month: "long" })} /> : "n/c"}
              </p>
              <button className="btn" onClick={() => openTender(t)}>
                Voir le dossier
              </button>
            </div>
          </motion.article>
        ))}
      </motion.div>

      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <WeekStrip />
        <ToVerify />
        <AskVeille />
      </div>
    </div>
  );
}
