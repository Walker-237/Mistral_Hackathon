"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import VeilleOrb from "./VeilleOrb";
import SimBanner from "./SimBanner";
import { StatusBadge } from "./Badges";
import { useVeille } from "./VeilleProvider";
import { useHydrated } from "@/lib/store";
import type { CompanyStats, Status, Tender } from "@/lib/types";

type Phase = "running" | "done" | "error" | "quota";
type Ev =
  | { type: "fetching"; records: number }
  | { type: "fetched"; scanned: number }
  | { type: "filtered"; scanned: number; passed: number; retained: number }
  | { type: "progress"; done: number; total: number; title: string }
  | { type: "tender"; done: number; total: number; tender: Tender }
  | { type: "retry"; note: string }
  | { type: "note"; text: string }
  | { type: "skip"; id: string; note: string }
  | { type: "done"; stats: CompanyStats; skipped: number; partial: boolean }
  | { type: "error"; code: string; message: string };

const nf = new Intl.NumberFormat("fr-FR");
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export default function Analyse() {
  const router = useRouter();
  const hydrated = useHydrated();
  const { company, isCustom, saveResult, recordRun, runsLeft, paid } = useVeille();
  const profile = isCustom ? company : null;
  const started = useRef(false);
  const alive = useRef(true);
  const got = useRef<Tender[]>([]);
  const known = useRef({ scanned: 0, passed: 0 });

  const [phase, setPhase] = useState<Phase>("running");
  const [records, setRecords] = useState(0);
  const [scanned, setScanned] = useState<number | null>(null);
  const [filt, setFilt] = useState<{ passed: number; retained: number } | null>(null);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [judged, setJudged] = useState<{ id: string; title: string; status: Status }[]>([]);
  const [counts, setCounts] = useState({ go: 0, verify: 0, nogo: 0 });
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const finish = useCallback(
    (stats: CompanyStats, partial: boolean) => {
      saveResult({ tenders: got.current, stats, at: new Date().toISOString(), partial });
    },
    [saveResult],
  );

  const run = useCallback(async () => {
    if (!profile) return;
    if (runsLeft <= 0) {
      setPhase("quota");
      return;
    }
    got.current = [];
    setPhase("running");
    setError(null);
    setRecords(0);
    setScanned(null);
    setFilt(null);
    setDone(0);
    setTotal(0);
    setTitle("");
    setJudged([]);
    setCounts({ go: 0, verify: 0, nogo: 0 });
    let counted = false;
    try {
      const res = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile }) });
      if (!res.ok || res.headers.get("content-type")?.includes("application/json")) {
        const j = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } };
        const e = j.error ?? { code: "internal", message: "Analyse impossible." };
        if (e.code === "quota") recordRun(true);
        if (!alive.current) return;
        setError(e);
        setPhase(e.code === "quota" ? "quota" : "error");
        return;
      }
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let finished = false;
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const ev = JSON.parse(line) as Ev;
          if (!alive.current) return;
          if (!counted) {
            counted = true;
            recordRun(); // the server accepted the run: it counts against today's 3
          }
          switch (ev.type) {
            case "fetching":
              setRecords(ev.records);
              break;
            case "fetched":
              setScanned(ev.scanned);
              known.current.scanned = ev.scanned;
              break;
            case "filtered":
              setFilt({ passed: ev.passed, retained: ev.retained });
              setTotal(ev.retained);
              known.current.passed = ev.passed;
              break;
            case "progress":
              setDone(ev.done);
              setTitle(ev.title);
              setNote("");
              break;
            case "tender":
              got.current.push(ev.tender);
              setDone(ev.done);
              setCounts((c) => ({ ...c, [ev.tender.status === "nogo" ? "nogo" : ev.tender.status]: c[ev.tender.status === "nogo" ? "nogo" : ev.tender.status] + 1 }));
              setJudged((j) => [{ id: ev.tender.id, title: ev.tender.title, status: ev.tender.status }, ...j].slice(0, 5));
              break;
            case "retry":
              setNote(`Le service est occupé (${ev.note}), Veille patiente…`);
              break;
            case "note":
              setNote(ev.text);
              break;
            case "error":
              throw Object.assign(new Error(ev.message), { code: ev.code });
            case "done":
              finished = true;
              finish(ev.stats, ev.partial);
              setPhase("done");
              setTimeout(() => alive.current && router.push("/aujourdhui"), 1600);
              break;
          }
        }
      }
      if (!finished) throw Object.assign(new Error("La connexion s’est interrompue avant la fin de l’analyse."), { code: "internal" });
    } catch (e) {
      if (alive.current) {
        setError({ code: (e as { code?: string }).code ?? "internal", message: e instanceof Error ? e.message : "Erreur inconnue." });
        setPhase("error");
      }
    }
  }, [profile, recordRun, finish, router, runsLeft]);

  useEffect(() => {
    if (!hydrated || !profile || !paid || started.current) return;
    started.current = true;
    void run();
  }, [hydrated, profile, paid, run]);

  function keepPartial() {
    const t = got.current;
    finish(
      {
        scanned: known.current.scanned,
        prefiltered: known.current.scanned - known.current.passed,
        analysed: t.length,
        keywordMatches: 0,
        go: t.filter((x) => x.decision === "go").length,
        verify: t.filter((x) => x.status === "verify").length,
        noGo: t.filter((x) => x.decision === "no-go").length,
        byRule: t.filter((x) => x.decidedBy === "rule").length,
      },
      true,
    );
    router.push("/aujourdhui");
  }

  if (hydrated && !profile) {
    return (
      <div className="mx-auto max-w-md pt-16 text-center">
        <p className="text-muted">Aucun profil à analyser.</p>
        <Link href="/bienvenue" className="btn mt-4">
          Créer mon profil
        </Link>
      </div>
    );
  }

  if (hydrated && profile && !paid) {
    return (
      <div className="mx-auto max-w-md pt-16 text-center">
        <p className="text-muted">Dernière étape : choisissez une offre (paiement simulé) pour lancer l’analyse de {profile.name}.</p>
        <Link href="/offres" className="btn mt-4">
          Choisir mon offre
        </Link>
      </div>
    );
  }

  const pct = total ? (done / total) * 100 : 0;
  const step = (ok: boolean, active: boolean, label: React.ReactNode) => (
    <li className={`flex items-center gap-3 text-left text-[15px] ${ok || active ? "text-ink" : "text-muted"}`}>
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${ok ? "bg-ink text-on-ink" : active ? "border-2 border-ink/20 border-t-ink" : "border border-ink/10"}`}>
        {ok ? <Check size={12} /> : active ? <motion.span className="block h-full w-full rounded-full" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }} /> : null}
      </span>
      {label}
    </li>
  );

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center pt-2 text-center">
      <SimBanner>Analyse réelle : avis lus en direct sur le BOAMP (7 derniers jours), jugés par Mistral. Votre profil n’est pas conservé côté serveur.</SimBanner>
      <VeilleOrb key={phase === "error" || phase === "quota" ? phase : "main"} size={phase === "error" || phase === "quota" ? "md" : "xl"} mood={phase === "running" ? "analyzing" : phase === "error" ? "worried" : phase === "quota" ? "sleepy" : "watching"} foundKey={counts.go} interactive />
      <h1 className="mt-10 text-[30px] font-light tracking-tight sm:text-[38px]">
        {phase === "running" && "Veille analyse les avis…"}
        {phase === "done" && "Analyse terminée"}
        {phase === "error" && "L’analyse s’est arrêtée"}
        {phase === "quota" && "Limite du jour atteinte"}
      </h1>

      {(phase === "running" || phase === "done") && (
        <>
          <ul className="mt-8 w-full max-w-sm space-y-3" aria-live="polite">
            {step(
              scanned !== null,
              scanned === null,
              <span className="tabular-nums">{scanned === null ? `Lecture de ${nf.format(records)} avis…` : `${nf.format(scanned)} avis lus`}</span>,
            )}
            {step(
              filt !== null,
              scanned !== null && filt === null,
              filt ? (
                <span className="tabular-nums">
                  {nf.format(filt.passed)} passent le pré-filtre, {filt.retained} retenus
                </span>
              ) : (
                "Pré-filtre : codes CPV, mots-clés, zone, délai"
              ),
            )}
            {step(
              phase === "done",
              filt !== null && phase === "running",
              <span className="tabular-nums">{filt ? `${done}/${total} analysés` : "Analyse par Mistral"}</span>,
            )}
          </ul>
          {filt && (
            <div className="mt-5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-ink/10">
              <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            </div>
          )}
          <div className="mt-6 h-12 w-full">
            <AnimatePresence mode="wait">
              {phase === "running" && filt && (
                <motion.p key={title || "init"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }} className="line-clamp-2 text-[15px] text-ink/70">
                  {title ? `Lecture : ${title}` : ""}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          {note && <p className="text-xs text-warn-fg">{note}</p>}

          <ul className="mt-4 w-full max-w-md space-y-2 text-left">
            <AnimatePresence initial={false}>
              {judged.map((j) => (
                <motion.li key={j.id} layout initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} className="flex items-center gap-3 rounded-2xl bg-card px-4 py-2.5 text-sm ring-1 ring-line">
                  <span className="w-[78px] shrink-0">
                    <StatusBadge status={j.status} />
                  </span>
                  <span className="min-w-0 truncate">{clip(j.title, 80)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {phase === "running" && filt && (
            <p className="mt-4 text-xs text-muted">
              GO {counts.go} · À vérifier {counts.verify} · NO-GO {counts.nogo}
            </p>
          )}
          {phase === "done" && <p className="mt-6 text-muted">Je prépare votre briefing…</p>}
        </>
      )}

      {phase === "quota" && (
        <>
          <p className="mt-4 max-w-md text-[15px] text-muted">{error?.message ?? "Vous avez lancé 3 analyses aujourd’hui sur ce navigateur. C’est la limite, pour garder la démonstration gratuite."}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/aujourdhui" className="btn">
              Voir mes résultats
            </Link>
            <Link href="/demo" className="btn-ghost">
              Mode démo
            </Link>
          </div>
        </>
      )}

      {phase === "error" && (
        <>
          <p role="alert" className="mt-4 max-w-md rounded-2xl bg-card px-4 py-3 text-sm leading-relaxed text-urgent ring-1 ring-line">
            {error?.message}
          </p>
          {error?.code === "no_key" && <p className="mt-3 max-w-md text-xs text-muted">Pour tester en local : ajoutez MISTRAL_API_KEY dans web/.env.local puis relancez le serveur.</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {error?.code !== "no_key" && runsLeft > 0 && (
              <button className="btn" onClick={() => void run()}>
                Réessayer
              </button>
            )}
            {got.current.length > 0 && (
              <button className="btn-ghost" onClick={keepPartial}>
                Garder les {got.current.length} avis déjà jugés
              </button>
            )}
            <Link href="/demo" className="btn-ghost">
              Ouvrir le mode démo
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
