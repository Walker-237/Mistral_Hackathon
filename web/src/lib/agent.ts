// Server only. A TypeScript port of the Python agent's decision step (tenderwatch/decide.py, rules.py, prefilter.py, baseline.py).
// The prompt text is NOT retyped here: it is read from data/agent_spec.json, which scripts/export_web_data.py copies out of decide.py.
import spec from "../../data/agent_spec.json";
import type { LiveTender } from "./boamp";
import type { Profile } from "./types";
import { GENERIC } from "./profile";

type Extraction = {
  estimated_value_eur?: number | null;
  lots?: { estimated_value_eur?: number | null }[];
  conditions_deferred_to_rc?: boolean;
  [k: string]: unknown;
};

const SYSTEM = spec.SYSTEM;
export const EXTRACT_SYSTEM = spec.EXTRACT_SYSTEM;
const RC_CHECK = spec.RC_CHECK;
const THIN = spec.THIN_NOTICE_CHARS;
const NOTICE_CHARS = spec.NOTICE_CHARS;

const num = (x: unknown): number | null => {
  const n = parseFloat(String(x).replace(/ /g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const eur = (n: number) => Math.round(n).toLocaleString("en-US").replace(/,/g, ",") + " €";

// ---- rules.py ----
export function regionRule(t: { dept: string | null }, p: Profile): string | null {
  const depts = (t.dept ?? "").split(",").filter(Boolean);
  if (p.regions?.length && depts.length && !p.remote_ok && !depts.some((d) => p.regions.includes(d))) {
    return `Zone non couverte : départements de l'avis ${depts.join(", ")}; départements couverts par l'entreprise ${p.regions.join(", ")}`;
  }
  return null;
}

export function amountRule(ex: Extraction, p: Profile): ["block" | "verify", string] | [null, null] {
  const cap = num(p.max_contract_eur);
  if (!cap) return [null, null];
  const value = num(ex.estimated_value_eur);
  const lots = (ex.lots ?? []).map((l) => num(l?.estimated_value_eur)).filter((v): v is number => v !== null && v > 0);
  if (value === null || value <= 0) return ["verify", `Montant estimé non indiqué : vérifier qu'il reste sous le plafond de ${eur(cap)}`];
  if (value <= cap) return [null, null];
  const fitting = lots.filter((v) => v <= cap);
  if (lots.length > 1 && fitting.length)
    return ["verify", `Montant total ${eur(value)} au-dessus du plafond de ${eur(cap)}, mais ${fitting.length} lot(s) individuel(s) en dessous : vérifier si l'on peut candidater par lot`];
  return ["block", `Montant estimé ${eur(value)} supérieur au plafond de ${eur(cap)} de l'entreprise`];
}

// ---- prefilter.py + baseline.py ----
const lc = (x: string | null | undefined) => (x ?? "").toLowerCase();
/** Keywords that identify a trade: single generic words (construction, bâtiment, travaux, service…) are ignored. */
const distinctive = (kws: string[]) => kws.filter((k) => !GENERIC.has(k.toLowerCase()));
/** Does the company do works (CPV 45)? Yes if it has a 45 code, or if no code is set and a service reads like works. */
const WORKS_SERVICE = /travaux|r[ée]novation|peinture|pl[âa]tr|menuiserie|ma[çc]onnerie|plomberie|[ée]lectricit|couverture|isolation|construction|gros [œo]uvre|second [œo]uvre/i;
function doesWorks(p: Profile): boolean {
  const cpv = p.prefilter!.cpv_prefixes;
  return cpv.length ? cpv.some((c) => c.startsWith("45") || "45".startsWith(c)) : p.services.some((s) => WORKS_SERVICE.test(s));
}

/** What the notice is about vs what the company does: CPV first, distinctive keywords only for notices without a code. null = in scope. */
export function scope(t: LiveTender, p: Profile): string | null {
  const cfg = p.prefilter!;
  const kws = distinctive(cfg.include_keywords);
  const inTitle = kws.some((k) => lc(t.objet).includes(k.toLowerCase()));
  if (t.cpv) {
    // A works notice (CPV 45) is out for a services company, whatever its title says.
    if (t.cpv.startsWith("45") && !doesWorks(p)) return `hors périmètre (travaux, CPV ${t.cpv})`;
    if (cfg.cpv_prefixes.length) return cfg.cpv_prefixes.some((x) => t.cpv!.startsWith(x)) ? null : `hors périmètre (CPV ${t.cpv})`;
    // No code on the company side (only free-text services): distinctive keywords in the title decide.
    return inTitle ? null : "hors périmètre (aucun mot-clé distinctif dans l'objet)";
  }
  return inTitle ? null : "hors périmètre (pas de CPV, aucun mot-clé distinctif dans l'objet)";
}

export function prefilter(t: LiveTender, p: Profile, nowMs: number): string | null {
  const cfg = p.prefilter!;
  const out = scope(t, p);
  if (out) return out;
  if (t.deadline) {
    const dl = Date.parse(t.deadline);
    if (!Number.isNaN(dl) && dl < nowMs + cfg.min_days_to_deadline * 86_400_000) return "date limite trop proche ou dépassée";
  }
  return regionRule(t, p);
}

export function baselineGo(t: LiveTender, p: Profile): boolean {
  const cfg = p.prefilter!;
  const objet = lc(t.objet);
  const text = lc(t.text);
  if (cfg.exclude_keywords.some((k) => objet.includes(k.toLowerCase()))) return false;
  return distinctive(cfg.include_keywords).some((k) => objet.includes(k.toLowerCase()) || text.includes(k.toLowerCase()));
}

// ---- decide.py ----
const norm = (s: unknown) =>
  String(s)
    .normalize("NFKD")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function quoteFound(quote: string, source: string): boolean {
  const strings = [...quote.matchAll(/"([^"]*)"(\s*:)?/g)].filter((m) => !m[2] && norm(m[1])).map((m) => m[1]);
  return (strings.length ? strings : [quote]).every((v) => norm(v) && source.includes(norm(v)));
}

type RawReason = { text?: string; source?: string; quote?: string } | string;
function formatReasons(reasons: RawReason[], notice: string, profile: unknown): string[] {
  const sources = { avis: norm(notice), profil: norm(JSON.stringify(profile)) };
  return reasons.map((r) => {
    if (typeof r !== "object" || r === null) return `${r} [sans citation]`;
    const source = r.source === "profil" ? "profil" : "avis";
    const quote = String(r.quote ?? "").trim();
    return `${r.text ?? ""} [${source} : « ${quote} »]` + (quoteFound(quote, sources[source]) ? "" : " ⚠ citation non vérifiée");
  });
}

function confidenceLevel(v: unknown, ex: Extraction, notice: string): "high" | "medium" | "low" {
  if (notice.length < THIN || ex.conditions_deferred_to_rc) return "low";
  const s = String(v).toLowerCase();
  return (spec.CONFIDENCE as string[]).includes(s) ? (s as "high" | "medium" | "low") : "low";
}

export type Decision = {
  decision: "go" | "no-go";
  decided_by: "rule" | "llm";
  purchase_type: string | null;
  confidence: "high" | "medium" | "low";
  reasons: string[];
  to_verify: string[];
  business_unit: string | null;
  checklist: string[];
};

const ruleResult = (reason: string, confidence: Decision["confidence"], toVerify: string[] = []): Decision => ({
  decision: "no-go",
  decided_by: "rule",
  purchase_type: null,
  confidence,
  reasons: [`${reason} [règle déterministe, appliquée avant le LLM]`],
  to_verify: toVerify,
  business_unit: null,
  checklist: [],
});

// ---- llm.py: sequential calls, throttled, retried on 429 / 5xx ----
const MIN_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 6;
let lastCall = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function chatJson(key: string, system: string, user: string, onRetry?: (s: string) => void): Promise<Record<string, unknown>> {
  for (let json = 1; json <= 2; json++) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const gap = MIN_INTERVAL_MS - (Date.now() - lastCall);
      if (gap > 0) await sleep(gap);
      let res: Response | null = null;
      try {
        res = await fetch("https://api.mistral.ai/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: "mistral-small-latest",
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        /* network error or timeout: retried below */
      }
      lastCall = Date.now();
      if (res?.ok) {
        const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        try {
          return JSON.parse(j.choices?.[0]?.message?.content ?? "");
        } catch {
          break; // invalid JSON: one more try
        }
      }
      const status = res?.status ?? 0;
      if (res && status !== 429 && status < 500) throw new Error(`Mistral ${status}`);
      if (attempt === MAX_ATTEMPTS) throw new Error(`Mistral ${status || "réseau"} après ${MAX_ATTEMPTS} essais`);
      const ra = Number(res?.headers.get("retry-after"));
      const delay = Number.isFinite(ra) && ra > 0 ? ra * 1000 : Math.min(2 ** attempt, 30) * 1000 + Math.random() * 1000;
      onRetry?.(`API ${status || "réseau"}, nouvel essai ${attempt}/${MAX_ATTEMPTS - 1}`);
      await sleep(delay);
    }
  }
  throw new Error("Réponse JSON invalide");
}

/** The prompt sent for one (tender, profile): exactly the Python `decide()` user message. */
export function buildUserMessage(profile: Profile, t: LiveTender): string {
  const p = Object.fromEntries(Object.entries(profile).filter(([k]) => k !== "prefilter" && k !== "custom"));
  return (
    `PROFIL ENTREPRISE:\n${JSON.stringify(p, null, 1)}\n\n` +
    `CODES DÉPARTEMENT DE L'AVIS (BOAMP) : ${t.dept || "inconnus"}\n\n` +
    `AVIS EXTRAIT:\n${JSON.stringify(t.extraction ?? {}, null, 1)}\n\n` +
    `TEXTE DE L'AVIS:\n${(t.text ?? "").slice(0, NOTICE_CHARS)}`
  );
}

/** extract.py: one extraction per notice, independent of the company. */
export async function extractNotice(key: string, t: LiveTender, onRetry?: (s: string) => void): Promise<Record<string, unknown>> {
  return chatJson(key, EXTRACT_SYSTEM, `Avis BOAMP ${t.idweb} :\n\n${t.text}`, onRetry);
}

/** analyze(): region rule, extraction, amount rule, then the LLM (same order as decide.analyze). */
export async function analyze(key: string, profile: Profile, t: LiveTender, onRetry?: (s: string) => void): Promise<{ decision: Decision; extraction: Record<string, unknown> | null }> {
  const region = regionRule(t, profile);
  if (region) return { decision: ruleResult(region, "medium"), extraction: null };
  const ex = (await extractNotice(key, t, onRetry)) as Extraction;
  t.extraction = ex;
  return { decision: await decide(key, profile, t, ex, onRetry), extraction: ex };
}

async function decide(key: string, profile: Profile, t: LiveTender, ex: Extraction, onRetry?: (s: string) => void): Promise<Decision> {
  const [kind, note] = amountRule(ex, profile);
  if (kind === "block") return ruleResult(note!, "high", ex.conditions_deferred_to_rc ? [RC_CHECK] : []);

  const out = await chatJson(key, SYSTEM, buildUserMessage(profile, t), onRetry);
  const p = Object.fromEntries(Object.entries(profile).filter(([k]) => k !== "prefilter" && k !== "custom"));
  const notice = t.text ?? "";
  const go = String(out.decision ?? "").toLowerCase().replace(/_/g, "-") === "go";
  const d: Decision = {
    decision: go ? "go" : "no-go",
    decided_by: "llm",
    purchase_type: (spec.PURCHASE_TYPES as string[]).includes(out.purchase_type as string) ? (out.purchase_type as string) : null,
    confidence: "low",
    reasons: formatReasons(Array.isArray(out.reasons) ? (out.reasons as RawReason[]) : [], notice, p),
    to_verify: Array.isArray(out.to_verify) ? (out.to_verify as string[]) : [],
    business_unit: typeof out.business_unit === "string" ? out.business_unit : null,
    checklist: Array.isArray(out.checklist) ? (out.checklist as string[]) : [],
  };
  if (ex.conditions_deferred_to_rc && !d.to_verify.length) d.to_verify = [RC_CHECK];
  if (kind === "verify") d.to_verify.push(note!);
  d.confidence = confidenceLevel(out.confidence, ex, notice);
  if (d.decision === "no-go") {
    d.business_unit = null;
    d.checklist = [];
  }
  return d;
}

/** Order the notices that passed the pre-filter, so the run keeps the most relevant ones: CPV match (longest prefix), keywords in the title, keywords in the text. */
export function relevance(t: LiveTender, p: Profile): number {
  const cfg = p.prefilter!;
  const objet = (t.objet ?? "").toLowerCase();
  const text = (t.text ?? "").toLowerCase();
  const cpvLen = t.cpv ? Math.max(0, ...cfg.cpv_prefixes.filter((x) => t.cpv!.startsWith(x)).map((x) => x.length)) : 0;
  const kws = distinctive(cfg.include_keywords);
  const inTitle = kws.filter((k) => objet.includes(k.toLowerCase())).length;
  const inText = kws.filter((k) => text.includes(k.toLowerCase())).length;
  return cpvLen * 2 + inTitle * 3 + inText;
}
