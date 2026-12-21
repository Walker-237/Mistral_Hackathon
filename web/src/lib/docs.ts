import type { DocKey, Docs, DocState } from "./types";

export const DOC_LIST: { key: DocKey; label: string; hint: string; match: RegExp }[] = [
  { key: "kbis", label: "Extrait Kbis", hint: "de moins de 3 mois", match: /kbis/i },
  { key: "urssaf", label: "Attestation de vigilance URSSAF", hint: "valable 6 mois", match: /urssaf|sociales?/i },
  { key: "fiscale", label: "Attestation fiscale", hint: "régularité fiscale", match: /fiscale?/i },
  { key: "rc", label: "Assurance RC pro", hint: "attestation en cours de validité", match: /assurance|rc pro/i },
  { key: "references", label: "Références", hint: "contrats similaires récents", match: /r[ée]f[ée]rences?/i },
];

export const MAX_CUSTOM_DOCS = 8;
/** Documents added by the company itself. */
export const customDocs = (docs: Docs): { key: `x:${string}`; label: string; state: DocState }[] =>
  (Object.keys(docs) as string[]).filter((k): k is `x:${string}` => k.startsWith("x:")).map((k) => ({ key: k, label: docs[k]?.label ?? k.slice(2), state: docs[k] }));

export const emptyDocs = (): Docs => Object.fromEntries(DOC_LIST.map((d) => [d.key, { have: false } as DocState])) as Docs;

/** Example documents for the five demo companies, so the "documents" parts of the UI have something to show. */
const ok = (validity?: string): DocState => ({ have: true, validity });
export const DEMO_DOCS: Record<string, Docs> = {
  batirenov: { kbis: ok("2027-02-10"), urssaf: ok("2026-11-30"), fiscale: ok("2027-03-01"), rc: ok("2027-06-30"), references: ok() },
  formaplus: { kbis: ok("2027-02-10"), urssaf: ok("2027-04-15"), fiscale: ok("2027-03-01"), rc: { have: false }, references: ok() },
  nuageo: { kbis: ok("2027-02-10"), urssaf: ok("2027-04-15"), fiscale: ok("2027-01-05"), rc: ok("2027-09-30"), references: ok() },
  proprete: { kbis: ok("2027-02-10"), urssaf: ok("2027-04-15"), fiscale: { have: false }, rc: ok("2027-06-30"), references: ok() },
  saveurs: { kbis: ok("2027-02-10"), urssaf: ok("2027-04-15"), fiscale: ok("2027-03-01"), rc: ok("2026-10-01"), references: ok() },
};

export type DocIssue = { key: string; label: string; problem: "manquant" | "expiré"; text: string };

export function docIssues(docs: Docs, refDate: string): DocIssue[] {
  const out: DocIssue[] = [];
  for (const d of DOC_LIST) {
    const s = docs[d.key];
    if (!s?.have) out.push({ key: d.key, label: d.label, problem: "manquant", text: `${d.label} : manquant` });
    else if (s.validity && s.validity < refDate) out.push({ key: d.key, label: d.label, problem: "expiré", text: `${d.label} : expiré` });
  }
  for (const c of customDocs(docs)) {
    if (!c.state.have) out.push({ key: c.key, label: c.label, problem: "manquant", text: `${c.label} : manquant` });
    else if (c.state.validity && c.state.validity < refDate) out.push({ key: c.key, label: c.label, problem: "expiré", text: `${c.label} : expiré` });
  }
  return out;
}

/** Is a checklist line from the notice covered by what the company declared? null = not a document we track. */
export function docCovered(line: string, docs: Docs, refDate: string): boolean | null {
  const ok = (s?: DocState) => Boolean(s?.have && !(s.validity && s.validity < refDate));
  const hits = DOC_LIST.filter((d) => d.match.test(line));
  const mine = customDocs(docs).filter((c) => line.toLowerCase().includes(c.label.toLowerCase()));
  if (!hits.length && !mine.length) return null;
  return hits.every((d) => ok(docs[d.key])) && mine.every((c) => ok(c.state));
}
