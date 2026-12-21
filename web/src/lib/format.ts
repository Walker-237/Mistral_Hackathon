export function fmtDate(iso: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  if (!iso) return "n/c";
  return new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("fr-FR", { ...opts, timeZone: "UTC" });
}

export function fmtEur(n: number | null): string {
  if (n === null) return "non\u00a0indiqué";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1).replace(".", ",")}\u00a0M€`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}\u00a0k€`;
  return `${n}\u00a0€`;
}

/** Whole days from `from` to `to` (ISO dates), negative if already past. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(from.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(to.slice(0, 10) + "T00:00:00Z");
  return Math.round((b - a) / 86_400_000);
}

export const PURCHASE_LABEL: Record<string, string> = {
  service: "Prestation de service",
  licence_ou_fourniture: "Licence / fourniture",
  travaux: "Travaux",
};

export const pct = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}\u00a0%` : "n/c");
