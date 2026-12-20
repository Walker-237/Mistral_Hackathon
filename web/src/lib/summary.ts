import { publicationWindow } from "./data";
import type { CompanyStats, Profile, Tender } from "./types";

/** Plain-language summary written from the numbers (a template, not a model call: the site makes no API calls). */
export function companySummary(p: Profile, s: CompanyStats, tenders: Tender[]): string[] {
  const out: string[] = [];
  out.push(
    `${s.scanned} notices published ${publicationWindow()} were scanned for ${p.name}. The pre-filter (CPV code, area, deadline) removed ${s.prefiltered}; the agent analysed the other ${s.analysed}.`,
  );
  out.push(
    `It recommends ${s.go} and rejects ${s.noGo}${s.byRule ? `, ${s.byRule} of them by a deterministic rule (area or amount cap)` : ""}. A keyword alert would have flagged ${s.keywordMatches}.`,
  );
  const supply = tenders.filter((t) => t.decision === "no-go" && t.purchaseType === "licence_ou_fourniture").length;
  const works = tenders.filter((t) => t.decision === "no-go" && t.purchaseType === "travaux").length;
  if (supply || works) {
    out.push(
      `Among the rejections: ${[supply && `${supply} licence or supply purchase${supply > 1 ? "s" : ""}`, works && `${works} works contract${works > 1 ? "s" : ""}`].filter(Boolean).join(" and ")}, which the company does not sell.`,
    );
  }
  if (s.analysed) {
    out.push(
      `${s.lowConfidence} of ${s.analysed} decisions are low confidence: conditions are usually deferred to the consultation rules (RC), which the agent does not read.`,
    );
  }
  return out;
}

export function overallSummary(g: { tendersScanned: number; keywordMatches: number; recommendations: number; analysed: number }): string[] {
  return [
    `${g.tendersScanned} notices published ${publicationWindow()} were checked against 5 company profiles. A keyword alert would have flagged ${g.keywordMatches} (company, tender) pairs; the agent analysed ${g.analysed} and recommends ${g.recommendations}.`,
    `The agent is deliberately conservative: it filters most of the noise a keyword alert produces, but on the blind hold-out it found only 2 of 8 labeled GOs. See the Evaluation page before trusting any single recommendation.`,
  ];
}
