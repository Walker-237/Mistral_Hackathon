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
  certifications: string[];
  not_certified: string[];
  services: string[];
  excluded_services: string[];
  business_units: { name: string; scope: string }[];
};

/** One row of data/demo_results.json: a (tender, company) decision, as exported by `run.py export-demo`. */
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

export type Extraction = {
  object?: string | null;
  location?: string | null;
  contract_duration?: string | null;
  award_criteria?: string | null;
  notes?: string | null;
  lots?: { number?: string; title?: string; estimated_value_eur?: number | null }[];
  requirements?: {
    certifications?: string[] | null;
    min_annual_revenue_eur?: number | null;
    references?: { sector?: string | null; count?: number | null; max_age_years?: number | null; description?: string | null }[];
    other?: string[] | null;
  };
};

export type Tender = {
  id: string;
  title: string;
  buyer: string;
  dept: string;
  deadline: string | null;
  url: string | null;
  decision: "go" | "no-go";
  confidence: "high" | "medium" | "low";
  decidedBy: "rule" | "llm";
  purchaseType: string | null;
  reasons: Reason[];
  toVerify: string[];
  businessUnit: string | null;
  checklist: string[];
  amountEur: number | null;
  extraction: Extraction | null;
  keywordMatch: boolean;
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

export type CompanyStats = {
  scanned: number;
  prefiltered: number;
  analysed: number;
  keywordMatches: number;
  go: number;
  noGo: number;
  byRule: number;
  lowConfidence: number;
};
