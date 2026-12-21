"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Orb from "./Orb";
import SimBanner from "./SimBanner";
import { useVeille } from "./VeilleProvider";
import { closestDemo } from "@/lib/profile";
import { useHydrated } from "@/lib/store";
import type { CompanyStats, Tender } from "@/lib/types";

type Phase = "running" | "done" | "fallback" | "error";
type Ev =
  | { type: "start"; total: number; scanned: number }
  | { type: "progress"; done: number; total: number; title: string }
  | { type: "tender"; done: number; total: number; decision: "go" | "verify" | "nogo" }
  | { type: "retry"; note: string }
  | { type: "done"; tenders: Tender[]; stats: CompanyStats; skipped: number }
  | { type: "error"; message: string };

export default function Analyse() {
  const router = useRouter();
  const hydrated = useHydrated();
  const { customProfile, saveResult, demoProfiles, tendersOf, statsOf } = useVeille();
  const started = useRef(false);
  const alive = useRef(true);
  const [phase, setPhase] = useState<Phase>("running");
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [counts, setCounts] = useState({ go: 0, verify: 0, nogo: 0 });
  const [error, setError] = useState("");
  const [fallbackName, setFallbackName] = useState("");

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const showFallback = useCallback(
    (reason: string) => {
      if (!customProfile) return;
      const demo = closestDemo(customProfile, demoProfiles);
      saveResult({ tenders: tendersOf(demo.id), stats: statsOf(demo.id), at: new Date().toISOString(), fallbackOf: demo.id, fallbackReason: reason });
      setFallbackName(demo.name);
      setPhase("fallback");
      setTimeout(() => alive.current && router.push("/aujourdhui"), 3200);
    },
    [customProfile, demoProfiles, router, saveResult, statsOf, tendersOf],
  );

  const run = useCallback(async () => {
    if (!customProfile) return;
    setPhase("running");
    setError("");
    setDone(0);
    setCounts({ go: 0, verify: 0, nogo: 0 });
    try {
      const res = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: customProfile }) });
      if (!res.ok || res.headers.get("content-type")?.includes("application/json")) {
        const j = (await res.json()) as { fallback?: boolean; reason?: string; error?: string };
        if (j.fallback) return showFallback(j.reason ?? "no_key");
        throw new Error(j.error ?? "Analyse impossible.");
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
          if (ev.type === "start") setTotal(ev.total);
          else if (ev.type === "progress") {
            setDone(ev.done);
            setTotal(ev.total);
            setTitle(ev.title);
            setNote("");
          } else if (ev.type === "tender") {
            setDone(ev.done);
            setCounts((c) => ({ ...c, [ev.decision]: c[ev.decision] + 1 }));
          } else if (ev.type === "retry") setNote(`Le service est occupé (${ev.note}), Veille patiente…`);
          else if (ev.type === "error") throw new Error(ev.message);
          else if (ev.type === "done") {
            finished = true;
            saveResult({ tenders: ev.tenders, stats: ev.stats, at: new Date().toISOString() });
            setDone(ev.stats.analysed);
            setTotal(ev.stats.analysed);
            setPhase("done");
            setTimeout(() => alive.current && router.push("/aujourdhui"), 1500);
          }
        }
      }
      if (!finished) throw new Error("La connexion s’est interrompue avant la fin de l’analyse.");
    } catch (e) {
      if (alive.current) {
        setError(e instanceof Error ? e.message : "Erreur inconnue.");
        setPhase("error");
      }
    }
  }, [customProfile, router, saveResult, showFallback]);

  useEffect(() => {
    if (!hydrated || !customProfile || started.current) return;
    started.current = true;
    void run();
  }, [hydrated, customProfile, run]);

  if (hydrated && !customProfile) {
    return (
      <div className="mx-auto max-w-md pt-16 text-center">
        <p className="text-muted">Aucun profil à analyser.</p>
        <Link href="/bienvenue" className="btn mt-4">
          Créer mon profil
        </Link>
      </div>
    );
  }

  const pct = total ? (done / total) * 100 : 0;
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center pt-2 text-center">
      <SimBanner>Analyse réelle par Mistral sur des avis déjà lus par l’agent (démonstration). Votre profil n’est pas conservé côté serveur.</SimBanner>
      <Orb size={150} thinking={phase === "running"} />
      <h1 className="mt-12 text-[32px] font-light tracking-tight sm:text-[40px]">
        {phase === "running" && "Veille analyse les avis…"}
        {phase === "done" && "Analyse terminée"}
        {phase === "fallback" && "Aperçu prêt"}
        {phase === "error" && "L’analyse s’est arrêtée"}
      </h1>

      {phase === "running" && (
        <>
          <p className="mt-6 text-[44px] font-light tabular-nums leading-none" aria-live="polite">
            {done}
            <span className="text-muted">/{total || "…"}</span>
          </p>
          <p className="mt-2 text-sm text-muted">avis analysés</p>
          <div className="mt-6 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-black/10">
            <motion.div className="h-full rounded-full bg-go-fg" animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
          </div>
          <div className="mt-8 h-16 w-full">
            <AnimatePresence mode="wait">
              <motion.p key={title || "init"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }} className="line-clamp-2 text-[15px] text-ink/70">
                {title ? `Lecture : ${title}` : "Préparation du pré-filtre…"}
              </motion.p>
            </AnimatePresence>
          </div>
          {note && <p className="text-xs text-warn-fg">{note}</p>}
          <div className="mt-4 flex gap-2 text-xs">
            <span className="rounded-full bg-go-bg px-3 py-1 text-go-fg">GO {counts.go}</span>
            <span className="rounded-full bg-warn-bg px-3 py-1 text-warn-fg">À vérifier {counts.verify}</span>
            <span className="rounded-full bg-nogo-bg px-3 py-1 text-nogo-fg">NO-GO {counts.nogo}</span>
          </div>
        </>
      )}
      {phase === "done" && <p className="mt-4 text-muted">Je prépare votre briefing…</p>}
      {phase === "fallback" && (
        <p className="mt-4 max-w-md rounded-2xl bg-warn-bg px-4 py-3 text-sm leading-relaxed text-warn-fg">
          L’analyse en direct n’est pas disponible ici (aucune clé Mistral sur ce serveur). Je vous montre les résultats de l’entreprise exemple la plus proche de votre profil : <b>{fallbackName}</b>.
        </p>
      )}
      {phase === "error" && (
        <>
          <p className="mt-4 max-w-md text-sm text-urgent">{error}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button className="btn" onClick={() => void run()}>
              Réessayer
            </button>
            <button className="btn-ghost" onClick={() => showFallback("error")}>
              Voir une entreprise exemple
            </button>
          </div>
        </>
      )}
    </div>
  );
}
