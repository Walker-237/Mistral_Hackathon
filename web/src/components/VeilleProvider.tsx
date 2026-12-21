"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEMO_DOCS, emptyDocs } from "@/lib/docs";
import { PlanId, resetAll, update, usePersisted } from "@/lib/store";
import type { AnalysisResult, CompanyStats, Dataset, Docs, Profile, Tender } from "@/lib/types";

type Ctx = {
  refDate: string;
  demoProfiles: Profile[];
  profiles: Profile[]; // demo companies + the one created in the profile builder, if any
  company: Profile;
  isCustom: boolean;
  result: AnalysisResult | undefined; // analysis of the custom company
  tenders: Tender[]; // decisions for the selected company
  stats: CompanyStats;
  docs: Docs;
  plan: PlanId | null;
  paid: boolean;
  customProfile: Profile | null;
  tendersOf: (profileId: string) => Tender[];
  statsOf: (profileId: string) => CompanyStats;
  setCompany: (id: string) => void;
  setDocs: (docs: Docs) => void;
  setPlan: (p: PlanId) => void;
  markPaid: () => void;
  saveCustom: (p: Profile, docs: Docs) => void;
  saveResult: (r: AnalysisResult) => void;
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

export default function VeilleProvider({ data, children }: { data: Dataset; children: ReactNode }) {
  const saved = usePersisted();
  const [open, setOpen] = useState<Tender | null>(null);

  const profiles = useMemo(() => (saved.custom ? [...data.profiles, saved.custom] : data.profiles), [data.profiles, saved.custom]);
  const company = profiles.find((p) => p.id === saved.companyId) ?? data.profiles[0];
  const isCustom = Boolean(company.custom);
  const result = isCustom ? saved.results[company.id] : undefined;
  const demoTenders = useMemo(() => data.tenders.filter((t) => t.profileId === company.id), [data.tenders, company.id]);
  const tenders = isCustom ? (result?.tenders ?? []) : demoTenders;
  const docs = saved.docs[company.id] ?? DEMO_DOCS[company.id] ?? emptyDocs();

  const setCompany = useCallback((id: string) => update((p) => ({ ...p, companyId: id })), []);
  const setDocs = useCallback((d: Docs) => update((p) => ({ ...p, docs: { ...p.docs, [company.id]: d } })), [company.id]);
  const setPlan = useCallback((plan: PlanId) => update((p) => ({ ...p, plan, paid: false })), []);
  const markPaid = useCallback(() => update((p) => ({ ...p, paid: true })), []);
  const saveCustom = useCallback(
    (c: Profile, d: Docs) => {
      const id = data.profiles.some((x) => x.id === c.id) ? `${c.id}-perso` : c.id;
      const profile = { ...c, id };
      update((p) => {
        const results = { ...p.results };
        delete results[id]; // a new profile means a new analysis
        return { ...p, companyId: id, custom: profile, docs: { ...p.docs, [id]: d }, results };
      });
    },
    [data.profiles],
  );
  const saveResult = useCallback((r: AnalysisResult) => update((p) => ({ ...p, results: { ...p.results, [p.companyId]: r } })), []);

  const value: Ctx = {
    refDate: data.refDate,
    demoProfiles: data.profiles,
    profiles,
    company,
    isCustom,
    result,
    tenders,
    stats: isCustom ? (result?.stats ?? ZERO) : (data.stats[company.id] ?? ZERO),
    docs,
    plan: saved.plan,
    paid: saved.paid,
    customProfile: saved.custom,
    tendersOf: (id) => data.tenders.filter((t) => t.profileId === id),
    statsOf: (id) => data.stats[id] ?? ZERO,
    setCompany,
    setDocs,
    setPlan,
    markPaid,
    saveCustom,
    saveResult,
    restart: resetAll,
    open,
    openTender: setOpen,
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
