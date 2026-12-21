"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEMO_DOCS, emptyDocs } from "@/lib/docs";
import { PlanId, resetAll, RUNS_PER_DAY, todayUtc, update, usePersisted } from "@/lib/store";
import type { AnalysisResult, CompanyStats, Dataset, Docs, Profile, Tender } from "@/lib/types";

type Ctx = {
  refDate: string; // "today" for the selected company: the run date for a live analysis, the last publication date for the demo
  demo: boolean;
  demoProfiles: Profile[];
  profiles: Profile[]; // the visitor's companies (+ the 5 fictional ones in demo mode)
  hasCompany: boolean;
  company: Profile;
  isCustom: boolean;
  result: AnalysisResult | undefined;
  tenders: Tender[];
  stats: CompanyStats;
  docs: Docs;
  plan: PlanId | null;
  paid: boolean;
  runsLeft: number;
  setCompany: (id: string) => void;
  setDocs: (docs: Docs) => void;
  setPlan: (p: PlanId) => void;
  markPaid: () => void;
  enterDemo: (id?: string) => void;
  exitDemo: () => void;
  saveCustom: (p: Profile, docs: Docs) => string;
  saveResult: (r: AnalysisResult) => void;
  recordRun: (full?: boolean) => void;
  restart: () => void;
  open: Tender | null;
  openTender: (t: Tender | null) => void;
};

const C = createContext<Ctx | null>(null);
export const useVeille = () => {
  const v = useContext(C);
  if (!v) throw new Error("VeilleProvider missing");
  return v;
};

const ZERO: CompanyStats = { scanned: 0, prefiltered: 0, analysed: 0, keywordMatches: 0, go: 0, verify: 0, noGo: 0, byRule: 0 };
const NONE: Profile = {
  id: "", name: "", sector: "", description: "", team_size: 0, revenue_eur: 0, max_contract_eur: 0, regions: [], remote_ok: false, references_by_sector: {},
  certifications: [], not_certified: [], services: [], excluded_services: [], business_units: [],
};

export default function VeilleProvider({ data, children }: { data: Dataset; children: ReactNode }) {
  const saved = usePersisted();
  const [open, setOpen] = useState<Tender | null>(null);

  const profiles = useMemo(() => (saved.demo ? [...data.profiles, ...saved.customs] : saved.customs), [data.profiles, saved.demo, saved.customs]);
  const company = profiles.find((p) => p.id === saved.companyId) ?? profiles[0] ?? NONE;
  const hasCompany = profiles.length > 0;
  const isCustom = Boolean(company.custom);
  const result = isCustom ? saved.results[company.id] : undefined;
  const demoTenders = useMemo(() => data.tenders.filter((t) => t.profileId === company.id), [data.tenders, company.id]);
  const tenders = isCustom ? (result?.tenders ?? []) : hasCompany ? demoTenders : [];
  const docs = saved.docs[company.id] ?? DEMO_DOCS[company.id] ?? emptyDocs();
  const usedToday = saved.runs.day === todayUtc() ? saved.runs.count : 0;

  const setCompany = useCallback((id: string) => update((p) => ({ ...p, companyId: id })), []);
  const setDocs = useCallback((d: Docs) => update((p) => ({ ...p, docs: { ...p.docs, [company.id]: d } })), [company.id]);
  const setPlan = useCallback((plan: PlanId) => update((p) => ({ ...p, plan, paid: false })), []);
  const markPaid = useCallback(() => update((p) => ({ ...p, paid: true })), []);
  const enterDemo = useCallback((id?: string) => update((p) => ({ ...p, demo: true, companyId: id ?? data.profiles[0].id })), [data.profiles]);
  const exitDemo = useCallback(() => update((p) => ({ ...p, demo: false, companyId: p.customs[0]?.id ?? "" })), []);
  const saveCustom = useCallback(
    (c: Profile, d: Docs) => {
      let id = c.id;
      const taken = (x: string) => data.profiles.some((q) => q.id === x) || saved.customs.some((q) => q.id === x);
      for (let n = 2; taken(id); n++) id = `${c.id}-${n}`;
      update((p) => ({ ...p, demo: false, companyId: id, customs: [...p.customs, { ...c, id }], docs: { ...p.docs, [id]: d } }));
      return id;
    },
    [data.profiles, saved.customs],
  );
  const saveResult = useCallback((r: AnalysisResult) => update((p) => ({ ...p, results: { ...p.results, [p.companyId]: r } })), []);
  const recordRun = useCallback((full = false) => {
    update((p) => {
      const day = todayUtc();
      const count = full ? RUNS_PER_DAY : (p.runs.day === day ? p.runs.count : 0) + 1;
      return { ...p, runs: { day, count } };
    });
  }, []);

  const value: Ctx = {
    refDate: isCustom ? (result?.at.slice(0, 10) ?? todayUtc()) : data.refDate,
    demo: saved.demo,
    demoProfiles: data.profiles,
    profiles,
    hasCompany,
    company,
    isCustom,
    result,
    tenders,
    stats: isCustom ? (result?.stats ?? ZERO) : hasCompany ? (data.stats[company.id] ?? ZERO) : ZERO,
    docs,
    plan: saved.plan,
    paid: saved.paid,
    runsLeft: Math.max(0, RUNS_PER_DAY - usedToday),
    setCompany,
    setDocs,
    setPlan,
    markPaid,
    enterDemo,
    exitDemo,
    saveCustom,
    saveResult,
    recordRun,
    restart: resetAll,
    open,
    openTender: setOpen,
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
