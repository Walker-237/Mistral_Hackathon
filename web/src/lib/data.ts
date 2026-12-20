import demo from "../../data/demo_results.json";
import meta from "../../data/meta.json";
import type { CompanyStats, EvalSet, Extraction, RawRow, Reason, Tender, Profile } from "./types";

const rows = demo as unknown as RawRow[];
const profiles = meta.profiles as unknown as Profile[];
const baseline = meta.baseline as unknown as Record<string, Record<string, string>>;

export const evaluation = meta.evaluation as unknown as EvalSet[];

const QUOTED = /^([\s\S]*?) \[(avis|profil) : « ([\s\S]*) »\](\s*⚠[^\n]*)?$/;
const RULE = /\s*\[règle déterministe[^\]]*\]/;

/** The agent writes reasons as: text [avis|profil : « exact quote »] (+ a warning if the quote was not found). */
export function parseReason(raw: string): Reason {
  if (RULE.test(raw)) return { text: raw.replace(RULE, "").trim(), source: "rule", quote: null, unverified: false };
  const m = raw.match(QUOTED);
  if (m) return { text: m[1].trim(), source: m[2] as "avis" | "profil", quote: m[3].trim(), unverified: Boolean(m[4]) };
  return { text: raw.trim(), source: null, quote: null, unverified: false };
}

const list = (s: string | null): string[] => (s ? (JSON.parse(s) as string[]) : []);

function toTender(r: RawRow): Tender {
  const extraction = r.extraction ? (JSON.parse(r.extraction) as Extraction & { estimated_value_eur?: number | null }) : null;
  const reasons = list(r.reasons).map(parseReason);
  const amount = extraction?.estimated_value_eur;
  return {
    id: r.idweb,
    title: r.objet ?? "(no title)",
    buyer: r.buyer ?? "Unknown buyer",
    dept: r.dept ?? "",
    deadline: r.deadline,
    url: r.url,
    decision: r.decision === "go" ? "go" : "no-go",
    confidence: r.confidence ?? "low",
    decidedBy: reasons.some((x) => x.source === "rule") ? "rule" : "llm",
    purchaseType: r.purchase_type,
    reasons,
    toVerify: list(r.to_verify),
    businessUnit: r.business_unit,
    checklist: list(r.checklist),
    amountEur: typeof amount === "number" && amount > 0 ? amount : null,
    extraction,
    keywordMatch: baseline[r.profile_id]?.[r.idweb] === "go",
  };
}

export function getProfiles(): Profile[] {
  return profiles;
}

export function getProfile(id: string): Profile | undefined {
  return profiles.find((p) => p.id === id);
}

export function getTenders(profileId: string): Tender[] {
  return rows
    .filter((r) => r.profile_id === profileId && r.status === "processed")
    .map(toTender)
    .sort((a, b) => Number(b.decision === "go") - Number(a.decision === "go") || (a.deadline ?? "9").localeCompare(b.deadline ?? "9"));
}

export function getStats(profileId: string): CompanyStats {
  const all = rows.filter((r) => r.profile_id === profileId);
  const tenders = getTenders(profileId);
  return {
    scanned: all.length,
    prefiltered: all.filter((r) => r.status === "filtered").length,
    analysed: tenders.length,
    keywordMatches: all.filter((r) => baseline[profileId]?.[r.idweb] === "go").length,
    go: tenders.filter((t) => t.decision === "go").length,
    noGo: tenders.filter((t) => t.decision === "no-go").length,
    byRule: tenders.filter((t) => t.decidedBy === "rule").length,
    lowConfidence: tenders.filter((t) => t.confidence === "low").length,
  };
}

export function getGlobalStats() {
  const perCompany = profiles.map((p) => ({ profile: p, stats: getStats(p.id) }));
  return {
    perCompany,
    tendersScanned: new Set(rows.map((r) => r.idweb)).size,
    keywordMatches: perCompany.reduce((s, c) => s + c.stats.keywordMatches, 0),
    recommendations: perCompany.reduce((s, c) => s + c.stats.go, 0),
    analysed: perCompany.reduce((s, c) => s + c.stats.analysed, 0),
  };
}

/** Publication dates of the scanned notices, e.g. "13-16 Dec 2026". */
export function publicationWindow(): string {
  const [lo, hi] = meta.published as [string, string];
  const d = (iso: string, withYear: boolean) =>
    new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
  return `${d(lo, false).split(" ")[0]}-${d(hi, true)}`;
}
