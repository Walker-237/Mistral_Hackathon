"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import Orb from "./Orb";
import DocsEditor from "./DocsEditor";
import { useVeille } from "./VeilleProvider";
import { emptyDocs } from "@/lib/docs";
import type { Docs, Profile } from "@/lib/types";

type Form = {
  name: string;
  services: string[];
  excluded: string[];
  regions: string[];
  remote: boolean;
  team: string;
  revenue: string;
  maxContract: string;
  certs: string[];
  refs: Record<string, string>;
  docs: Docs;
};

const SECTORS = ["collectivités territoriales", "santé", "enseignement", "industrie", "banque / assurance", "transport"];

function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const t = draft.trim().replace(/,$/, "");
    if (t && !value.includes(t)) onChange([...value, t]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          autoFocus
        />
        <button type="button" onClick={add} className="btn-ghost shrink-0" aria-label="Ajouter">
          <Plus size={16} />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-3 pr-1.5 text-sm ring-1 ring-line">
            {v}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-page" aria-label={`Retirer ${v}`}>
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Onboarding() {
  const router = useRouter();
  const { demoProfiles, setCompany, saveCustom } = useVeille();
  const [step, setStep] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const [f, setF] = useState<Form>({ name: "", services: [], excluded: [], regions: [], remote: false, team: "", revenue: "", maxContract: "", certs: [], refs: {}, docs: emptyDocs() });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));

  const steps = [
    {
      q: "Comment s’appelle votre entreprise ?",
      ok: f.name.trim().length > 1,
      body: <input type="text" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Nom de l’entreprise" autoFocus />,
    },
    {
      q: "Quels services proposez-vous ?",
      hint: "Tapez un service, puis Entrée.",
      ok: f.services.length > 0,
      body: <TagInput value={f.services} onChange={(v) => set("services", v)} placeholder="Ex. rénovation de bâtiments publics" />,
    },
    {
      q: "Et ce que vous ne faites pas ?",
      hint: "C’est ce qui évite les faux positifs. Vous pouvez passer.",
      ok: true,
      body: <TagInput value={f.excluded} onChange={(v) => set("excluded", v)} placeholder="Ex. gros œuvre, travaux d’amiante" />,
    },
    {
      q: "Où pouvez-vous intervenir ?",
      hint: "Numéros de départements (69, 01, 38…), ou travail à distance.",
      ok: f.remote || f.regions.length > 0,
      body: (
        <div className="space-y-4">
          <TagInput value={f.regions} onChange={(v) => set("regions", v.map((x) => x.replace(/\s/g, "")))} placeholder="Ex. 69" />
          <label className="flex cursor-pointer items-center gap-3 text-[15px]">
            <input type="checkbox" checked={f.remote} onChange={(e) => set("remote", e.target.checked)} className="h-4 w-4 accent-black" />
            Je peux travailler à distance, partout en France
          </label>
        </div>
      ),
    },
    {
      q: "Quelle est votre taille ?",
      ok: Number(f.team) > 0,
      body: (
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["team", "Effectif", "38"],
              ["revenue", "Chiffre d’affaires (€)", "4 100 000"],
              ["maxContract", "Marché maximum (€)", "500 000"],
            ] as const
          ).map(([k, label, ph]) => (
            <label key={k} className="block text-sm text-muted">
              {label}
              <input type="number" inputMode="numeric" min={0} value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={ph} className="mt-1.5 !text-ink" />
            </label>
          ))}
        </div>
      ),
    },
    {
      q: "Quelles certifications avez-vous ?",
      hint: "ISO 9001, Qualibat, Qualiopi… Vous pouvez passer.",
      ok: true,
      body: <TagInput value={f.certs} onChange={(v) => set("certs", v)} placeholder="Ex. ISO 27001" />,
    },
    {
      q: "Vos références, par secteur",
      hint: "Combien de contrats similaires avez-vous menés ? Laissez vide si aucun.",
      ok: true,
      body: (
        <div className="grid gap-3 sm:grid-cols-2">
          {SECTORS.map((s) => (
            <label key={s} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 text-sm">
              <span className="capitalize">{s}</span>
              <input type="number" min={0} value={f.refs[s] ?? ""} onChange={(e) => set("refs", { ...f.refs, [s]: e.target.value })} placeholder="0" className="!w-20 !rounded-lg !px-2 !py-1 text-right !text-sm" />
            </label>
          ))}
        </div>
      ),
    },
    {
      q: "Vos documents administratifs",
      hint: "Cochez ce que vous avez et jusqu’à quand c’est valable. Aucun fichier n’est envoyé.",
      ok: true,
      body: <DocsEditor docs={f.docs} onChange={(d) => set("docs", d)} />,
    },
  ];

  const last = step === steps.length;

  function finish() {
    const profile: Profile = {
      id: "custom",
      custom: true,
      name: f.name.trim(),
      sector: "",
      description: "",
      team_size: Number(f.team) || 0,
      revenue_eur: Number(f.revenue) || 0,
      max_contract_eur: Number(f.maxContract) || 0,
      regions: f.regions,
      remote_ok: f.remote,
      references_by_sector: Object.fromEntries(Object.entries(f.refs).map(([k, v]) => [k, Number(v) || 0])),
      certifications: f.certs,
      not_certified: [],
      services: f.services,
      excluded_services: f.excluded,
      business_units: [],
    };
    saveCustom(profile, f.docs);
    setStep(steps.length);
  }

  if (last) {
    return (
      <div className="rise mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center text-center">
        <Orb size={120} />
        <h1 className="mt-10 text-[40px] font-light tracking-tight">Votre veille est prête.</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Profil enregistré dans ce navigateur. Cette démonstration n’analyse pas encore de nouveaux avis pour votre entreprise : pour voir ce que Veille produit, essayez une entreprise exemple.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button className="btn" onClick={() => router.push("/")}>
            Voir ma veille
          </button>
          <button className="btn-ghost" onClick={() => router.push("/entreprise")}>
            Mon entreprise
          </button>
        </div>
      </div>
    );
  }

  const s = steps[step];
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center pt-4">
      <Orb size={88} />
      <p className="mt-8 text-sm text-muted">
        {step + 1} / {steps.length}
      </p>
      <h1 key={step} className="rise mt-2 text-center text-[34px] font-light leading-tight tracking-tight sm:text-[40px]">
        {s.q}
      </h1>
      {s.hint && <p className="mt-2 text-center text-[15px] text-muted">{s.hint}</p>}
      <div key={`b${step}`} className="rise mt-8 w-full">
        {s.body}
      </div>
      <div className="mt-8 flex w-full items-center justify-between">
        <button className="btn-ghost" onClick={() => setStep(step - 1)} style={{ visibility: step ? "visible" : "hidden" }}>
          <ArrowLeft size={15} /> Retour
        </button>
        <button className="btn" disabled={!s.ok} onClick={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}>
          {step === steps.length - 1 ? "Terminer" : "Continuer"}
        </button>
      </div>

      <div className="mt-12 w-full text-center">
        <button onClick={() => setDemoOpen((o) => !o)} className="rounded-full border border-line bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-page">
          Essayer avec une entreprise exemple
        </button>
        {demoOpen && (
          <div className="fade mt-3 flex flex-wrap justify-center gap-2">
            {demoProfiles.map((p) => (
              <button
                key={p.id}
                className="rounded-full bg-ink px-4 py-2 text-sm text-white hover:opacity-85"
                onClick={() => {
                  setCompany(p.id);
                  router.push("/");
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
