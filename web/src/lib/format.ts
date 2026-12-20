// Formatting helpers with no data import, so client components can use them without bundling the JSON.
export function fmtDate(iso: string | null): string {
  if (!iso) return "n/a";
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtEur(n: number | null): string {
  if (n === null) return "not stated";
  if (n >= 1_000_000) return `€${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `€${Math.round(n / 1_000)}k`;
  return `€${n}`;
}

export const PURCHASE_LABEL: Record<string, string> = {
  service: "Service",
  licence_ou_fourniture: "Licence / supply",
  travaux: "Works",
};

export const pct = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : "n/a");
