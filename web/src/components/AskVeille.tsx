"use client";
import { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import { DOC_LIST, docIssues } from "@/lib/docs";

const CHIPS = ["Pourquoi pas le marché du CHU ?", "Quels documents me manquent ?", "Quelle échéance est la plus proche ?"];

type Answer = { q: string; a: string; note?: boolean };

export default function AskVeille() {
  const { company, docs, refDate, isCustom } = useVeille();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Answer[]>([]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setQ("");
    try {
      const bad = new Set(docIssues(docs, refDate).map((d) => d.key));
      const documents = DOC_LIST.map((d) => {
        const s = docs[d.key];
        return `${d.label} : ${!s?.have ? "MANQUANT" : bad.has(d.key) ? "EXPIRÉ" : "présent"}${s?.have && s.validity ? ` (valable jusqu’au ${s.validity})` : ""}`;
      }).join(" ; ");
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text,
          profileId: company.id,
          custom: isCustom ? company : undefined,
          documents,
        }),
      });
      const j = (await res.json()) as { answer?: string; message?: string };
      setLog((l) => [{ q: text, a: j.answer ?? j.message ?? "Réponse indisponible.", note: !j.answer }, ...l]);
    } catch {
      setLog((l) => [{ q: text, a: "Je n’arrive pas à joindre le serveur. Réessayez dans un instant.", note: true }, ...l]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles size={15} /> Demandez à Veille
      </h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {CHIPS.map((c) => (
          <button key={c} onClick={() => ask(c)} disabled={busy} className="rounded-full border border-line px-3 py-1.5 text-left text-xs text-ink/80 transition-colors hover:bg-page disabled:opacity-50">
            {c}
          </button>
        ))}
      </div>
      {(busy || log.length > 0) && (
        <div className="mt-4 max-h-80 space-y-4 overflow-y-auto">
          {busy && <p className="text-sm text-muted">Veille réfléchit…</p>}
          {log.map((m, i) => (
            <div key={i} className="rise text-sm">
              <p className="text-muted">{m.q}</p>
              <p className={`mt-1 whitespace-pre-line leading-relaxed ${m.note ? "rounded-xl bg-page p-3 text-muted" : ""}`}>{m.a.replace(/\*\*/g, "")}</p>
            </div>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Posez une question sur vos avis…" maxLength={400} className="!rounded-full !py-2.5 !text-sm" aria-label="Votre question" />
        <button type="submit" disabled={busy || !q.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30" aria-label="Envoyer">
          <ArrowUp size={16} />
        </button>
      </form>
    </section>
  );
}
