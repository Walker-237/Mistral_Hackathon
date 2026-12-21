"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEMO_DOCS, emptyDocs } from "@/lib/docs";
import { update, usePersisted } from "@/lib/store";
import type { CompanyStats, Dataset, Docs, Profile, Tender } from "@/lib/types";

type Ctx = {
  refDate: string;
  demoProfiles: Profile[];
  profiles: Profile[]; // demo companies + the one created in onboarding, if any
  company: Profile;
  isCustom: boolean;
  tenders: Tender[]; // decisions for the selected company
  stats: CompanyStats;
  docs: Docs;
  setCompany: (id: string) => void;
  setDocs: (docs: Docs) => void;
  saveCustom: (p: Profile, docs: Docs) => void;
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
  const tenders = useMemo(() => data.tenders.filter((t) => t.profileId === company.id), [data.tenders, company.id]);
  const docs = saved.docs[company.id] ?? DEMO_DOCS[company.id] ?? emptyDocs();

  const setCompany = useCallback((id: string) => update((p) => ({ ...p, companyId: id })), []);
  const setDocs = useCallback((d: Docs) => update((p) => ({ ...p, docs: { ...p.docs, [company.id]: d } })), [company.id]);
  const saveCustom = useCallback((c: Profile, d: Docs) => update((p) => ({ companyId: c.id, custom: c, docs: { ...p.docs, [c.id]: d } })), []);

  const value: Ctx = {
    refDate: data.refDate,
    demoProfiles: data.profiles,
    profiles,
    company,
    isCustom,
    tenders,
    stats: data.stats[company.id] ?? ZERO,
    docs,
    setCompany,
    setDocs,
    saveCustom,
    open,
    openTender: setOpen,
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
