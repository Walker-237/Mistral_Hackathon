"use client";

import { useEffect, useMemo, useState } from "react";
import { fmtDate, fmtEur, PURCHASE_LABEL } from "@/lib/format";
import type { Reason, Tender } from "@/lib/types";
import { Chip, DecisionBadge } from "./ui";

type Filter = "go" | "no-go" | "all";

export default function TenderExplorer({ tenders }: { tenders: Tender[] }) {
  const [filter, setFilter] = useState<Filter>(tenders.some((t) => t.decision === "go") ? "go" : "all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = { go: tenders.filter((t) => t.decision === "go").length, "no-go": tenders.filter((t) => t.decision === "no-go").length, all: tenders.length };
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tenders.filter((t) => (filter === "all" || t.decision === filter) && (!q || `${t.title} ${t.buyer}`.toLowerCase().includes(q)));
  }, [tenders, filter, query]);
  const open = tenders.find((t) => t.id === openId) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tabs: { id: Filter; label: string }[] = [
    { id: "go", label: "GO" },
    { id: "no-go", label: "NO-GO" },
    { id: "all", label: "All" },
  ];

  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <h2 className="text-base font-semibold">Analysed tenders</h2>
        <div className="flex rounded-xl bg-bg p-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={filter === t.id}
              onClick={() => setFilter(t.id)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${filter === t.id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {t.label} <span className="font-normal text-muted">{counts[t.id]}</span>
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title or buyer"
          aria-label="Search tenders"
          className="ml-auto w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm outline-none placeholder:text-muted focus:border-accent sm:w-64"
        />
      </div>

      <ul className="divide-y divide-line px-2 py-2">
        {shown.length === 0 ? <li className="px-4 py-10 text-center text-sm text-muted">No tender matches.</li> : null}
        {shown.map((t) => (
          <li key={t.id}>
            <button onClick={() => setOpenId(t.id)} className="flex w-full items-start gap-4 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-bg">
              <span className="mt-0.5 w-16 shrink-0">
                <DecisionBadge decision={t.decision} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium leading-snug">{t.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span className="truncate">{t.buyer}</span>
                  {t.dept ? <span>· dept {t.dept}</span> : null}
                  {t.decision === "go" && t.businessUnit ? <Chip tone="accent">{t.businessUnit}</Chip> : null}
                  {t.decidedBy === "rule" ? <Chip>Rule</Chip> : null}
                  {t.confidence === "low" ? <span>· low confidence</span> : null}
                </span>
              </span>
              <span className="hidden shrink-0 text-right text-xs sm:block">
                <span className="block font-medium text-ink">{fmtEur(t.amountEur)}</span>
                <span className="block text-muted">due {fmtDate(t.deadline)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {open ? <DetailPanel key={open.id} tender={open} onClose={() => setOpenId(null)} /> : null}
    </section>
  );
}

const SOURCE: Record<string, string> = { avis: "From the notice", profil: "From the company profile", rule: "Deterministic rule" };

function ReasonItem({ r }: { r: Reason }) {
  return (
    <li className="rounded-xl border border-line p-3.5">
      <p className="text-sm leading-relaxed">{r.text}</p>
      {r.source ? (
        <div className="mt-2 flex items-center gap-2">
          <Chip tone={r.source === "rule" ? "accent" : "neutral"}>{SOURCE[r.source]}</Chip>
          {r.unverified ? <Chip tone="warn">quote not found in source</Chip> : null}
        </div>
      ) : null}
      {r.quote ? <blockquote className="mt-2 border-l-2 border-accent/30 pl-3 text-xs leading-relaxed text-muted">« {r.quote} »</blockquote> : null}
    </li>
  );
}

function DetailPanel({ tender: t, onClose }: { tender: Tender; onClose: () => void }) {
  const [done, setDone] = useState<Record<number, boolean>>({});
  const ex = t.extraction;
  const req = ex?.requirements;
  const facts: [string, string | null | undefined][] = [
    ["Purchase type", t.purchaseType ? PURCHASE_LABEL[t.purchaseType] : null],
    ["Estimated amount", t.amountEur === null ? "not stated" : fmtEur(t.amountEur)],
    ["Deadline", fmtDate(t.deadline)],
    ["Place", ex?.location],
    ["Duration", ex?.contract_duration],
    ["Award criteria", ex?.award_criteria],
    ["Certifications asked", req?.certifications?.length ? req.certifications.join(", ") : null],
    ["Lots", ex?.lots?.length ? `${ex.lots.length} lot${ex.lots.length > 1 ? "s" : ""}` : null],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Tender detail">
      <button aria-label="Close detail" onClick={onClose} className="absolute inset-0 bg-ink/30 backdrop-blur-[1px]" />
      <aside className="relative flex h-full w-full max-w-[560px] flex-col overflow-y-auto bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-white/95 px-6 py-5 backdrop-blur">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <DecisionBadge decision={t.decision} />
              <Chip>{t.confidence} confidence</Chip>
              {t.decidedBy === "rule" ? <Chip tone="accent">decided by rule</Chip> : null}
            </div>
            <h3 className="mt-2.5 text-base font-semibold leading-snug">{t.title}</h3>
            <p className="mt-1 text-sm text-muted">
              {t.buyer}
              {t.dept ? ` · dept ${t.dept}` : ""}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink" aria-label="Close">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="space-y-7 px-6 py-6">
          {t.businessUnit ? (
            <div className="rounded-2xl bg-accent-soft p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">Routed to</p>
              <p className="mt-1 text-sm font-semibold">{t.businessUnit}</p>
            </div>
          ) : null}

          <section>
            <h4 className="mb-2.5 text-sm font-semibold">Why {t.decision === "go" ? "go" : "no-go"}</h4>
            <ul className="space-y-2.5">
              {t.reasons.map((r, i) => (
                <ReasonItem key={i} r={r} />
              ))}
            </ul>
          </section>

          {t.toVerify.length ? (
            <section>
              <h4 className="mb-2.5 text-sm font-semibold">To verify in the consultation documents</h4>
              <ul className="space-y-2">
                {t.toVerify.map((v) => (
                  <li key={v} className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
                    {v}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {t.decision === "go" && t.checklist.length ? (
            <section>
              <h4 className="mb-2.5 text-sm font-semibold">Documents to submit</h4>
              <ul className="space-y-1.5">
                {t.checklist.map((c, i) => (
                  <li key={c}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1 text-sm hover:bg-bg">
                      <input type="checkbox" checked={Boolean(done[i])} onChange={() => setDone({ ...done, [i]: !done[i] })} className="mt-1 h-4 w-4 accent-accent" />
                      <span className={done[i] ? "text-muted line-through" : ""}>{c}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <h4 className="mb-2.5 text-sm font-semibold">From the notice</h4>
            <dl className="divide-y divide-line rounded-xl border border-line text-sm">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-4 px-3.5 py-2.5">
                    <dt className="w-36 shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 flex-1">{v}</dd>
                  </div>
                ))}
            </dl>
            {ex?.notes ? <p className="mt-3 text-xs leading-relaxed text-muted">{ex.notes}</p> : null}
          </section>

          {t.url ? (
            <a href={t.url} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
              Open the notice on BOAMP
            </a>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
