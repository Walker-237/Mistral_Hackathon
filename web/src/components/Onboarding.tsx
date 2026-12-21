"use client";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Minus, Plus, X } from "lucide-react";
import VeilleOrb from "./VeilleOrb";
import DocsEditor from "./DocsEditor";
import SimBanner from "./SimBanner";
import { useVeille } from "./VeilleProvider";
import { emptyDocs } from "@/lib/docs";
import { fmtEur } from "@/lib/format";
import { buildProfile, fromServices, SERVICE_PRESETS as PRESETS_FOR_CPV, CERT_SUGGESTIONS, DEPT_PRESETS, DEPT_RE, EXCLUDED_SUGGESTIONS, MAX_SECTORS, SECTORS, cleanSector, sectorsOf, SERVICE_PRESETS, type ProfileForm } from "@/lib/profile";
import type { Docs } from "@/lib/types";

type Form = ProfileForm & { docs: Docs };

function OtherSector({ onAdd }: { onAdd: (s: string) => void }) {
  const [v, setV] = useState("");
  const add = () => { const s = cleanSector(v); if (s) { onAdd(s); setV(""); } };
  return (
    <div className="mt-3 flex gap-2">
      <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} maxLength={60} aria-label="Autre secteur" placeholder="Autre secteur (ex. : aéroports, eau et assainissement)" className="min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 py-2.5 text-sm" />
      <button type="button" onClick={add} className="btn-ghost rounded-full px-4 text-sm">Ajouter</button>
    </div>
  );
}

function TagInput({ value, onChange, placeholder, suggestions = [], validate, autoFocus = true }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; suggestions?: string[]; validate?: (v: string) => string | null; autoFocus?: boolean }) {
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const add = (raw: string) => {
    const t = raw.trim().replace(/,$/, "");
    if (!t) return;
    const bad = validate?.(t) ?? null;
    setErr(bad);
    if (bad) return;
    if (!value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setDraft("");
  };
  const left = suggestions.filter((s) => !value.includes(s));
  return (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => {
            setDraft(e.target.value);
            setErr(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(draft);
            }
          }}
          autoFocus={autoFocus}
          aria-label={placeholder}
        />
        <button type="button" onClick={() => add(draft)} className="btn-ghost shrink-0" aria-label="Ajouter">
          <Plus size={16} /> Ajouter
        </button>
      </div>
      {err && <p className="mt-2 text-sm text-urgent">{err}</p>}
      {value.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          <AnimatePresence>
            {value.map((v) => (
              <motion.span key={v} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="inline-flex items-center gap-1.5 rounded-full bg-accent-tint py-1 pl-3.5 pr-1.5 text-sm text-ink ring-1 ring-accent">
                {v}
                <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-accent/25" aria-label={`Retirer ${v}`}>
                  <X size={12} />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
      {left.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs text-muted">Suggestions</p>
          <div className="flex flex-wrap gap-2">
            {left.map((s) => (
              <button key={s} type="button" onClick={() => onChange([...value, s])} className="rounded-full border border-line bg-card px-3 py-1.5 text-sm transition-colors hover:border-accent hover:bg-accent-tint">
                + {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NumberField({ label, value, onChange, suffix, error }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; error?: string | null }) {
  return (
    <label className="block text-sm text-muted">
      {label}
      <div className="relative mt-1.5">
        <input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => onChange(e.target.value)} className={`!text-ink ${error ? "!border-urgent" : ""}`} />
        {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink/40">{suffix}</span>}
      </div>
      {error && <span className="mt-1.5 block text-urgent">{error}</span>}
    </label>
  );
}

const pos = (v: string) => Number(v) > 0 && Number.isFinite(Number(v));

export default function Onboarding() {
  const router = useRouter();
  const { saveCustom, refDate, paid } = useVeille();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [tried, setTried] = useState(false);
  const [maxStep, setMaxStep] = useState(0);
  // Near-miss exclusions suggested by Mistral once the services are known (one call per distinct list of services).
  const [sug, setSug] = useState<{ for: string; state: "loading" | "done" | "none" } | null>(null);
  const exclTouched = useRef(false);
  const cpvFor = useRef("");
  const [cpvLoading, setCpvLoading] = useState(false);
  const [f, setF] = useState<Form>({ name: "", description: "", services: [], excluded: [], regions: [], remote: false, team: "", revenue: "", maxContract: "", certs: [], refs: {}, docs: emptyDocs() });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));

  const steps = useMemo(
    () => [
      {
        title: "Comment s’appelle votre entreprise ?",
        hint: "Une entreprise fictive convient très bien pour essayer.",
        error: f.name.trim().length < 2 ? "Entrez un nom d’au moins 2 caractères." : null,
        body: <input type="text" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex. Atelier Lumière" autoFocus maxLength={80} aria-label="Nom de l’entreprise" />,
      },
      {
        title: "Que fait-elle, en une phrase ?",
        hint: "Ville, taille, activité. Veille s’en sert pour comprendre votre contexte.",
        error: f.description.trim().length < 10 ? "Écrivez au moins une courte phrase (10 caractères)." : null,
        body: <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} placeholder="Ex. PME de 20 personnes à Lyon, rénovation de bâtiments publics." autoFocus maxLength={300} aria-label="Description" />,
      },
      {
        title: "Quels services proposez-vous ?",
        hint: "Choisissez dans les suggestions ou écrivez les vôtres. Les suggestions règlent aussi le pré-filtre (codes CPV).",
        error: f.services.length === 0 ? "Ajoutez au moins un service." : null,
        body: <TagInput value={f.services} onChange={(v) => set("services", v)} placeholder="Ajouter un service, puis Entrée" suggestions={SERVICE_PRESETS.map((p) => p.label)} />,
      },
      {
        title: "Et ce que vous ne faites pas ?",
        hint: "Facultatif. Retirez ce qui ne convient pas, ajoutez le reste. Si vous passez, Veille écarte quand même tout ce qui sort de vos services.",
        error: null,
        body: (
          <div>
            {sug?.state === "loading" && <p className="mb-3 text-center text-sm text-muted">Veille cherche les confusions possibles…</p>}
            <TagInput
              value={f.excluded}
              onChange={(v) => { exclTouched.current = true; set("excluded", v); }}
              placeholder="Ajouter une exclusion"
              suggestions={sug?.state === "done" ? [] : EXCLUDED_SUGGESTIONS}
            />
          </div>
        ),
      },
      {
        title: "Où pouvez-vous intervenir ?",
        hint: "Départements (69, 75, 2A…), ou travail à distance partout en France.",
        error: !f.remote && f.regions.length === 0 ? "Ajoutez un département ou cochez « à distance »." : null,
        body: (
          <div className="space-y-5">
            <TagInput
              value={f.regions}
              onChange={(v) => set("regions", v.map((x) => x.toUpperCase()))}
              placeholder="Numéro de département, ex. 69"
              validate={(v) => (DEPT_RE.test(v.toUpperCase()) ? null : "Numéro de département invalide (ex. 69, 75, 2A, 971).")}
            />
            <div className="flex flex-wrap gap-2">
              {DEPT_PRESETS.map((d) => (
                <button key={d.label} type="button" onClick={() => set("regions", [...new Set([...f.regions, ...d.depts])])} className="rounded-full border border-line bg-card px-3 py-1.5 text-sm hover:border-accent hover:bg-accent-tint">
                  + {d.label}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-[15px]">
              <input type="checkbox" checked={f.remote} onChange={(e) => set("remote", e.target.checked)} className="h-4 w-4 accent-black" />
              Je peux aussi travailler à distance, partout en France
            </label>
          </div>
        ),
      },
      {
        title: "Quelle est votre taille ?",
        hint: "Le montant maximum sert de plafond : au-dessus, Veille écarte l’avis sans appeler le modèle.",
        error: !(Number.isInteger(Number(f.team)) && pos(f.team)) ? "Indiquez un effectif (nombre entier)." : !pos(f.revenue) ? "Indiquez le chiffre d’affaires annuel." : !pos(f.maxContract) ? "Indiquez le montant maximum d’un marché." : null,
        body: (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField label="Effectif" value={f.team} onChange={(v) => set("team", v)} suffix="pers." error={tried && !(Number.isInteger(Number(f.team)) && pos(f.team)) ? "Nombre entier requis." : null} />
              <NumberField label="Chiffre d’affaires" value={f.revenue} onChange={(v) => set("revenue", v)} suffix="€" error={tried && !pos(f.revenue) ? "Requis." : null} />
              <NumberField label="Marché maximum" value={f.maxContract} onChange={(v) => set("maxContract", v)} suffix="€" error={tried && !pos(f.maxContract) ? "Requis." : null} />
            </div>
            {pos(f.revenue) && pos(f.maxContract) && Number(f.maxContract) > Number(f.revenue) && (
              <p className="rounded-xl bg-warn-bg px-4 py-2.5 text-sm text-warn-fg">Le montant maximum ({fmtEur(Number(f.maxContract))}) dépasse votre chiffre d’affaires annuel : vérifiez.</p>
            )}
          </div>
        ),
      },
      {
        title: "Quelles certifications avez-vous ?",
        hint: "Facultatif. Les avis qui en exigent d’autres seront signalés.",
        error: null,
        body: <TagInput value={f.certs} onChange={(v) => set("certs", v)} placeholder="Ajouter une certification" suggestions={CERT_SUGGESTIONS} />,
      },
      {
        title: "Vos références, par secteur",
        hint: "Combien de contrats similaires avez-vous menés ? Laissez à 0 si aucun.",
        error: null,
        body: (
          <>
          <div className="grid gap-3 sm:grid-cols-2">
            {sectorsOf(f.refs).map((s) => {
              const n = Number(f.refs[s]) || 0;
              return (
                <div key={s} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-2.5 text-sm">
                  <span className="block first-letter:uppercase">{s}</span>
                  <span className="flex items-center gap-2">
                    <button type="button" aria-label={`Moins ${s}`} onClick={() => set("refs", { ...f.refs, [s]: String(Math.max(0, n - 1)) })} className="grid h-7 w-7 place-items-center rounded-full bg-page hover:bg-line">
                      <Minus size={13} />
                    </button>
                    <span className="w-6 text-center tabular-nums">{n}</span>
                    <button type="button" aria-label={`Plus ${s}`} onClick={() => set("refs", { ...f.refs, [s]: String(Math.min(99, n + 1)) })} className="grid h-7 w-7 place-items-center rounded-full bg-page hover:bg-line">
                      <Plus size={13} />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
          {sectorsOf(f.refs).length < MAX_SECTORS && <OtherSector onAdd={(s) => !(s in f.refs) && !SECTORS.includes(s) && set("refs", { ...f.refs, [s]: "1" })} />}
        </>
        ),
      },
      {
        title: "Vos documents administratifs",
        hint: "Cochez ce que vous avez et jusqu’à quand c’est valable. Aucun fichier n’est envoyé.",
        error: null,
        body: <DocsEditor docs={f.docs} onChange={(d) => set("docs", d)} refDate={refDate} />,
      },
      {
        title: "Codes marchés publics détectés",
        hint: "Veille cherche d’abord les avis dont le code (CPV) correspond à vos services. Retirez ce qui ne vous concerne pas, ajoutez un code si vous le connaissez.",
        error: (f.cpv ?? []).length === 0 && !cpvLoading ? "Gardez ou ajoutez au moins un code, sinon Veille ne peut pas cibler vos avis." : null,
        body: (
          <div>
            {cpvLoading && <p className="mb-3 text-center text-sm text-muted">Veille associe vos services aux codes CPV…</p>}
            <TagInput
              value={f.cpv ?? []}
              onChange={(v) => set("cpv", v)}
              placeholder="Ajouter un code CPV (2 à 8 chiffres), ex. 909"
              validate={(v) => (/^\d{2,8}(\s.*)?$/.test(v) ? null : "Un code CPV commence par 2 à 8 chiffres (ex. 909).")}
              autoFocus={false}
            />
          </div>
        ),
      },
      {
        title: "Tout est prêt ?",
        hint: "Veille va lire les avis pour cette entreprise. Le profil suit le même format que les entreprises exemples.",
        error: null,
        body: (
          <div className="card divide-y divide-line text-left text-sm">
            {[
              ["Entreprise", f.name],
              ["Services", f.services.join(" · ")],
              ["Exclusions", f.excluded.join(" · ") || "aucune"],
              ["Zone", `${f.regions.join(", ") || "n/c"}${f.remote ? " + à distance" : ""}`],
              ["Taille", `${f.team} pers. · CA ${fmtEur(Number(f.revenue))} · marché max ${fmtEur(Number(f.maxContract))}`],
              ["Certifications", f.certs.join(", ") || "aucune"],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-4 px-5 py-3">
                <span className="w-28 shrink-0 text-muted">{k}</span>
                <span className="min-w-0 break-words">{v}</span>
              </div>
            ))}
          </div>
        ),
      },
    ],
    [f, tried, refDate, sug?.state, cpvLoading],
  );

  const s = steps[step];
  const last = step === steps.length - 1;

  /** Asks the server for 4-6 likely near-miss exclusions; they arrive as pre-selected chips unless the visitor already typed their own. */
  function suggestExclusions(services: string[]) {
    const key = services.join("|").toLowerCase();
    if (sug?.for === key) return;
    setSug({ for: key, state: "loading" });
    fetch("/api/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ services }) })
      .then((r) => (r.ok ? r.json() : { suggestions: [] }))
      .then((j: { suggestions?: string[] }) => {
        const list = Array.isArray(j.suggestions) ? j.suggestions.slice(0, 6) : [];
        setSug({ for: key, state: list.length ? "done" : "none" });
        if (list.length) setF((o) => ({ ...o, excluded: exclTouched.current ? [...new Set([...o.excluded, ...list])] : list }));
      })
      .catch(() => setSug({ for: key, state: "none" }));
  }

  /** Maps the services to CPV prefixes with one Mistral call (falls back to the built-in mapping), shown as editable chips. */
  function detectCpv(services: string[]) {
    const key = services.join("|").toLowerCase();
    if (cpvFor.current === key) return;
    cpvFor.current = key;
    const presets = PRESETS_FOR_CPV.filter((p) => services.includes(p.label));
    const fallback = [...new Set([...presets.flatMap((p) => p.cpv), ...fromServices(services.filter((x) => !presets.some((p) => p.label === x))).cpv])];
    setCpvLoading(true);
    set("cpv", fallback);
    fetch("/api/cpv", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ services }) })
      .then((r) => (r.ok ? r.json() : { cpv: [] }))
      .then((j: { cpv?: string[] }) => {
        if (cpvFor.current === key && Array.isArray(j.cpv) && j.cpv.length) set("cpv", j.cpv.slice(0, 8));
      })
      .catch(() => {})
      .finally(() => cpvFor.current === key && setCpvLoading(false));
  }

  function next() {
    if (s.error) {
      setTried(true);
      return;
    }
    setTried(false);
    if (last) {
      saveCustom(buildProfile(f), f.docs);
      router.push(paid ? "/analyse" : "/offres");
      return;
    }
    if (step === 2) suggestExclusions(f.services);
    if (step === 8) detectCpv(f.services);
    setDir(1);
    setStep(step + 1);
    setMaxStep((m) => Math.max(m, step + 1));
  }
  function back() {
    setTried(false);
    setDir(-1);
    setStep(step - 1);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center pt-2">
      <SimBanner />
      <VeilleOrb size="md" interactive nodKey={maxStep} />
      <div className="mt-7 w-full max-w-xs" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1} aria-label="Progression">
        <div className="flex gap-1">
          {steps.map((_, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10">
              <motion.span className="block h-full rounded-full bg-ink" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }} />
            </span>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-muted">
          Étape {step + 1} sur {steps.length}
        </p>
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={step}
          custom={dir}
          initial={{ opacity: 0, x: 40 * dir }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 * dir }}
          transition={{ type: "spring", stiffness: 340, damping: 32 }}
          className="mt-6 w-full"
        >
          <h1 className="text-center text-[32px] font-light leading-tight tracking-tight sm:text-[40px]">{s.title}</h1>
          <p className="mx-auto mt-2 max-w-lg text-center text-[15px] text-muted">{s.hint}</p>
          <div className="mt-8 w-full">{s.body}</div>
          {tried && s.error && <p className="mt-4 text-center text-sm text-urgent">{s.error}</p>}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex w-full items-center justify-between">
        <button className="btn-ghost" onClick={back} style={{ visibility: step ? "visible" : "hidden" }}>
          <ArrowLeft size={15} /> Retour
        </button>
        <button className="btn" onClick={next}>
          {last ? (paid ? "Lancer l’analyse" : "Choisir mon offre") : step === 3 && f.excluded.length === 0 ? "Passer" : "Continuer"}
        </button>
      </div>

    </div>
  );
}
