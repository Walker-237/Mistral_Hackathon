"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useVeille } from "./VeilleProvider";
import { Deadline, StatusBadge } from "./Badges";
import { daysBetween, fmtDate, fmtEur } from "@/lib/format";
import type { Status } from "@/lib/types";

const FILTERS: { id: Status | "all"; label: string }[] = [
  { id: "all", label: "Tous" },
  { id: "go", label: "GO" },
  { id: "verify", label: "À vérifier" },
  { id: "nogo", label: "NO-GO" },
];

export default function AvisView() {
  const { company, tenders, stats, refDate, openTender } = useVeille();
  const [filter, setFilter] = useState<Status | "all">("all");
  const [q, setQ] = useState("");

  const counts = useMemo(() => ({ all: tenders.length, go: tenders.filter((t) => t.status === "go").length, verify: tenders.filter((t) => t.status === "verify").length, nogo: tenders.filter((t) => t.status === "nogo").length }), [tenders]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return tenders.filter((t) => (filter === "all" || t.status === filter) && (!n || `${t.title} ${t.buyer} ${t.id} ${t.dept} ${t.businessUnit ?? ""}`.toLowerCase().includes(n)));
  }, [tenders, filter, q]);

  return (
    <div>
      <h1 className="text-[34px] font-light tracking-tight">Tous les avis</h1>
      <p className="mt-1 text-[15px] text-muted">
        {tenders.length
          ? `${tenders.length} avis analysés pour ${company.name}, sur ${stats.scanned} lus. Les autres ont été écartés d’office (code CPV, zone, délai).`
          : `Aucun avis analysé pour ${company.name} dans cette démonstration. Choisissez une entreprise exemple en haut à droite.`}
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-full border border-line bg-card p-1">
          {FILTERS.map((f) => (
            <button key={f.id} onClick={() => setFilter(f.id)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-colors ${filter === f.id ? "bg-ink text-on-ink" : "text-muted hover:text-ink"}`}>
              {f.label} <span className="opacity-60">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-80">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un acheteur, un objet…" className="!rounded-full !py-2.5 !pl-10 !text-sm" aria-label="Rechercher" />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {shown.map((t) => (
          <button key={t.key} onClick={() => openTender(t)} className="card group flex w-full flex-col gap-3 p-4 text-left transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:gap-5 sm:px-5">
            <span className="w-[92px] shrink-0">
              <StatusBadge status={t.status} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{t.title}</span>
              <span className="block truncate text-sm text-muted">
                {t.buyer}
                {t.dept && ` · ${t.dept}`} · avis {t.id}
              </span>
            </span>
            <span className="flex shrink-0 gap-6 text-sm sm:text-right">
              <span className="w-32 whitespace-nowrap">
                <span className="block text-xs text-muted">Échéance</span>
                {t.deadline ? <Deadline days={daysBetween(refDate, t.deadline)} date={fmtDate(t.deadline, { day: "numeric", month: "short" })} /> : "n/c"}
              </span>
              <span className="w-24 whitespace-nowrap">
                <span className="block text-xs text-muted">Montant</span>
                {fmtEur(t.amountEur)}
              </span>
            </span>
          </button>
        ))}
        {tenders.length > 0 && shown.length === 0 && <p className="card p-8 text-center text-sm text-muted">Aucun avis ne correspond.</p>}
      </div>
    </div>
  );
}
