import type { Status, Tender } from "@/lib/types";

const STATUS: Record<Status, { label: string; cls: string }> = {
  go: { label: "GO", cls: "bg-go-bg text-go-fg" },
  verify: { label: "À vérifier", cls: "bg-warn-bg text-warn-fg" },
  nogo: { label: "NO-GO", cls: "bg-nogo-bg text-nogo-fg" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS[status];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

const CONF = { high: "Confiance élevée", medium: "Confiance moyenne", low: "Confiance faible" } as const;

export function ConfidenceChip({ level }: { level: Tender["confidence"] }) {
  return <span className="inline-flex items-center whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{CONF[level]}</span>;
}

/** "11 janv. · J-26" always on one line; red under 7 days. */
export function Deadline({ days, date }: { days: number | null; date: string }) {
  const urgent = days !== null && days >= 0 && days < 7;
  return (
    <span className={`whitespace-nowrap ${urgent ? "font-medium text-urgent" : ""}`}>
      {date}
      {days !== null && days >= 0 ? ` · J-${days}` : ""}
    </span>
  );
}
