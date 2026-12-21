export type Profile = {
  id: string;
  name: string;
  sector: string;
  description: string;
  team_size: number;
  revenue_eur: number;
  max_contract_eur: number;
  regions: string[];
  remote_ok: boolean;
  references_by_sector: Record<string, number>;
  certifications: string[];
  not_certified: string[];
  services: string[];
  excluded_services: string[];
  business_units: { name: string; scope: string }[];
  prefilter?: { cpv_prefixes: string[]; include_keywords: string[]; exclude_keywords: string[]; min_days_to_deadline: number };
  custom?: boolean;
};

/** One row of data/demo_results.json, as exported by `run.py export-demo`. */
export type RawRow = {
  profile_id: string;
  status: "processed" | "filtered" | "error";
  decision: "go" | "no-go" | null;
  confidence: "high" | "medium" | "low" | null;
  reasons: string | null;
  purchase_type: string | null;
  to_verify: string | null;
  business_unit: string | null;
  checklist: string | null;
  idweb: string;
  objet: string | null;
  buyer: string | null;
  dept: string | null;
  deadline: string | null;
  url: string | null;
  extraction: string | null;
};

export type Reason = {
  text: string;
  source: "avis" | "profil" | "rule" | null;
  quote: string | null;
  unverified: boolean;
};

/** go = recommended; verify = recommended but amount unknown or a quote could not be verified; nogo = rejected. */
export type Status = "go" | "verify" | "nogo";

export type Tender = {
  key: string;
  id: string;
  profileId: string;
  title: string;
  buyer: string;
  dept: string;
  deadline: string | null;
  url: string | null;
  decision: "go" | "no-go";
  status: Status;
  statusWhy: string | null;
  confidence: "high" | "medium" | "low";
  decidedBy: "rule" | "llm";
  purchaseType: string | null;
  reasons: Reason[];
  toVerify: string[];
  businessUnit: string | null;
  checklist: string[];
  amountEur: number | null;
  location: string | null;
  duration: string | null;
  keywordMatch: boolean;
};

export type CompanyStats = {
  scanned: number;
  prefiltered: number;
  analysed: number;
  keywordMatches: number;
  go: number;
  verify: number;
  noGo: number;
  byRule: number;
};

/** What the client needs: no raw extractions, no evaluation tables. */
export type Dataset = {
  profiles: Profile[];
  tenders: Tender[];
  stats: Record<string, CompanyStats>;
  refDate: string;
};

export type EvalSystem = {
  name: string;
  agree: number;
  n: number;
  go_answers: number;
  tp: number;
  positives: number;
  by_profile: Record<string, { agree: number; n: number }>;
};

export type EvalSet = {
  id: string;
  title: string;
  process: string;
  pairs: number;
  go: number;
  systems: EvalSystem[];
};

export type DocKey = "kbis" | "urssaf" | "fiscale" | "rc" | "references";
export type DocState = { have: boolean; validity?: string; label?: string };
/** The five usual documents, plus documents the company added itself under "x:<slug>" keys (with a label). */
export type Docs = Record<DocKey, DocState> & { [custom: `x:${string}`]: DocState };

/** Result of analysing a company created in the profile builder, kept in the visitor's browser. */
export type AnalysisResult = {
  tenders: Tender[];
  stats: CompanyStats;
  at: string;
    /** True when the run stopped on its time budget: only the notices judged so far are kept. */
  partial?: boolean;
};
