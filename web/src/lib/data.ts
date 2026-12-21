// Server only: reads the JSON at build/request time so the 2 MB export never reaches the browser.
import demo from "../../data/demo_results.json";
import meta from "../../data/meta.json";
import type { CompanyStats, Dataset, EvalSet, RawRow, Reason, Status, Tender, Profile } from "./types";
import type { Decision } from "./agent";
import type { LiveTender } from "./boamp";

const rows = demo as unknown as RawRow[];
const baseline = meta.baseline as unknown as Record<string, Record<string, string>>;
export const evaluation = meta.evaluation as unknown as EvalSet[];
export const profiles = meta.profiles as unknown as Profile[];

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
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function toTender(r: RawRow): Tender {
  const ex = r.extraction ? (JSON.parse(r.extraction) as { object?: string | null; location?: string | null; contract_duration?: string | null; estimated_value_eur?: number | null }) : null;
  const reasons = list(r.reasons).map(parseReason);
  const amount = typeof ex?.estimated_value_eur === "number" && ex.estimated_value_eur > 0 ? ex.estimated_value_eur : null;
  const go = r.decision === "go";
  const why: string[] = [];
  if (go && amount === null) why.push("montant non indiqué dans l’avis");
  if (go && reasons.some((x) => x.unverified)) why.push("une citation n’a pas pu être retrouvée dans l’avis");
  const status: Status = !go ? "nogo" : why.length ? "verify" : "go";
  return {
    key: `${r.profile_id}:${r.idweb}`,
    id: r.idweb,
    profileId: r.profile_id,
    title: cut((ex?.object || r.objet || "(sans titre)").replace(/\s+/g, " "), 170),
    buyer: r.buyer ?? "Acheteur inconnu",
    dept: r.dept ?? "",
    deadline: r.deadline,
    url: r.url,
    decision: go ? "go" : "no-go",
    status,
    statusWhy: why.length ? why.join(" ; ") : null,
    confidence: r.confidence ?? "low",
    decidedBy: reasons.some((x) => x.source === "rule") ? "rule" : "llm",
    purchaseType: r.purchase_type,
    reasons,
    toVerify: list(r.to_verify),
    businessUnit: r.business_unit,
    checklist: list(r.checklist),
    amountEur: amount,
    location: ex?.location ?? null,
    duration: ex?.contract_duration ?? null,
    keywordMatch: baseline[r.profile_id]?.[r.idweb] === "go",
  };
}

const rank: Record<Status, number> = { go: 0, verify: 1, nogo: 2 };

let cache: Dataset | null = null;
export function getDataset(): Dataset {
  if (cache) return cache;
  const tenders = rows
    .filter((r) => r.status === "processed")
    .map(toTender)
    .sort((a, b) => rank[a.status] - rank[b.status] || (a.deadline ?? "9").localeCompare(b.deadline ?? "9"));
  const stats: Record<string, CompanyStats> = {};
  for (const p of profiles) {
    const all = rows.filter((r) => r.profile_id === p.id);
    const t = tenders.filter((x) => x.profileId === p.id);
    stats[p.id] = {
      scanned: all.length,
      prefiltered: all.filter((r) => r.status === "filtered").length,
      analysed: t.length,
      keywordMatches: all.filter((r) => baseline[p.id]?.[r.idweb] === "go").length,
      go: t.filter((x) => x.decision === "go").length,
      verify: t.filter((x) => x.status === "verify").length,
      noGo: t.filter((x) => x.decision === "no-go").length,
      byRule: t.filter((x) => x.decidedBy === "rule").length,
    };
  }
  // The demo has no "today": the reference date is the last publication date in the data (deadlines count from there).
  const refDate = (meta.published as [string, string])[1];
  cache = { profiles, tenders, stats, refDate };
  return cache;
}

/** A live decision from /api/analyse, shaped like a row of demo_results.json so it goes through the same toTender(). */
export function decisionToTender(profileId: string, t: LiveTender, d: Decision, keywordMatch: boolean): Tender {
  const tender = toTender({
    profile_id: profileId,
    status: "processed",
    decision: d.decision,
    confidence: d.confidence,
    reasons: JSON.stringify(d.reasons),
    purchase_type: d.purchase_type,
    to_verify: JSON.stringify(d.to_verify),
    business_unit: d.business_unit,
    checklist: JSON.stringify(d.checklist),
    idweb: t.idweb,
    objet: t.objet,
    buyer: t.buyer,
    dept: t.dept,
    deadline: t.deadline,
    url: t.url,
    extraction: JSON.stringify(t.extraction),
  });
  return { ...tender, keywordMatch };
}
