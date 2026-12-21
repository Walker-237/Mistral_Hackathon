// Isomorphic: builds a company profile in the same JSON schema as data/profiles/*.json, and validates one received by an API route.
import type { Profile } from "./types";

export type ServicePreset = { label: string; cpv: string[]; kw: string[] };

/** Suggested services, each with the CPV prefixes and keywords the pre-filter will use (same style as data/profiles/*.json). */
export const SERVICE_PRESETS: ServicePreset[] = [
  { label: "Développement web et mobile sur mesure", cpv: ["72"], kw: ["logiciel", "application", "développement", "site web"] },
  { label: "Migration et infogérance cloud", cpv: ["72", "48", "503"], kw: ["cloud", "infogérance", "hébergement"] },
  { label: "Data engineering et IA", cpv: ["72", "73"], kw: ["data", "intelligence artificielle", "données"] },
  { label: "Audit cybersécurité", cpv: ["72"], kw: ["cybersécurité", "sécurité informatique"] },
  { label: "Rénovation second œuvre (peinture, plâtrerie)", cpv: ["4500", "452", "453", "454"], kw: ["travaux", "rénovation", "peinture", "plâtrerie", "menuiserie"] },
  { label: "Nettoyage de locaux", cpv: ["909", "9091", "9061"], kw: ["nettoyage", "propreté", "entretien des locaux"] },
  { label: "Entretien d'espaces verts", cpv: ["77"], kw: ["espaces verts"] },
  { label: "Formation professionnelle", cpv: ["80"], kw: ["formation"] },
  { label: "Conseil et conduite du changement", cpv: ["79", "794"], kw: ["conseil", "accompagnement", "assistance"] },
  { label: "Restauration collective", cpv: ["55", "15"], kw: ["restauration", "repas", "cantine"] },
];

export const EXCLUDED_SUGGESTIONS = ["Gros œuvre", "Désamiantage", "Fourniture de matériel", "Achat de licences", "Infogérance on-premise 24/7", "Édition de progiciels", "Travaux de voirie"];
export const CERT_SUGGESTIONS = ["ISO 9001", "ISO 27001", "ISO 14001", "Qualibat", "RGE", "MASE", "Qualiopi", "HDS"];
/**
 * Reference sectors offered at onboarding. The key is what goes into references_by_sector and is read by the
 * decision step next to the notice's extraction (buyer_sector: collectivité territoriale | État | santé |
 * enseignement | autre, and references[].sector, free text). Each key therefore starts with the word the
 * extraction uses for that buyer type ("enseignement", "santé") and carries the synonyms a notice would use.
 */
export const SECTORS = [
  "collectivités territoriales",
  "enseignement scolaire (écoles, collèges, lycées)",
  "enseignement supérieur",
  "tertiaire / bureaux",
  "logement social",
  "culture et sport",
  "santé et médico-social",
  "industrie",
  "transport",
  "banque/assurance",
  "défense",
];
export const MAX_SECTORS = 20;
/** Cleans a custom sector typed by the user. */
export const cleanSector = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60).toLowerCase();
/** Every sector of a form: the presets, then the custom ones the user added (kept even at 0). */
export const sectorsOf = (refs: Record<string, string>) => [...SECTORS, ...Object.keys(refs).filter((k) => !SECTORS.includes(k))].slice(0, MAX_SECTORS);
export const DEPT_PRESETS: { label: string; depts: string[] }[] = [
  { label: "Île-de-France", depts: ["75", "77", "78", "91", "92", "93", "94", "95"] },
  { label: "Auvergne-Rhône-Alpes (Rhône, Isère, Loire…)", depts: ["69", "01", "38", "42", "07", "26", "73", "74"] },
  { label: "Occitanie (Haute-Garonne…)", depts: ["31", "34", "30", "11", "66"] },
  { label: "Nouvelle-Aquitaine (Gironde…)", depts: ["33", "24", "40", "47", "64"] },
];
export const DEPT_RE = /^(0[1-9]|[1-8]\d|9[0-5]|2A|2B|97[1-6])$/;

const STOP = new Set(["avec", "pour", "dans", "sur", "des", "les", "une", "sans", "hors", "et", "de", "du", "la", "le", "en", "au", "aux"]);

export const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "entreprise";

const words = (s: string) => s.toLowerCase().split(/[^a-zà-ÿœ]+/).filter((w) => w.length >= 5 && !STOP.has(w));

export type ProfileForm = {
  name: string;
  description: string;
  services: string[];
  excluded: string[];
  regions: string[];
  remote: boolean;
  team: string;
  revenue: string;
  maxContract: string;
  certs: string[];
  refs: Record<string, string>;
};

export function buildProfile(f: ProfileForm): Profile {
  const presets = SERVICE_PRESETS.filter((p) => f.services.includes(p.label));
  const cpv = [...new Set(presets.flatMap((p) => p.cpv))];
  const kw = [...new Set([...presets.flatMap((p) => p.kw), ...f.services.filter((s) => !presets.some((p) => p.label === s)).flatMap(words)])].slice(0, 14);
  const exclude = [...new Set(f.excluded.flatMap((e) => [e.toLowerCase(), ...words(e)]))].slice(0, 10);
  const name = f.name.trim();
  return {
    id: slug(name),
    custom: true,
    name,
    sector: presets[0]?.label.split(" (")[0] ?? "Entreprise fictive",
    description: f.description.trim(),
    team_size: Number(f.team) || 0,
    revenue_eur: Number(f.revenue) || 0,
    max_contract_eur: Number(f.maxContract) || 0,
    regions: f.regions,
    remote_ok: f.remote,
    certifications: f.certs,
    not_certified: [],
    services: f.services,
    excluded_services: f.excluded,
    references_by_sector: Object.fromEntries(sectorsOf(f.refs).map((s) => [s, Number(f.refs[s]) || 0])),
    business_units: [{ name: "Équipe appels d'offres", scope: f.services.join(", ") }],
    prefilter: { cpv_prefixes: cpv, include_keywords: kw, exclude_keywords: exclude, min_days_to_deadline: 5 },
  };
}

const str = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");
const strs = (x: unknown, max = 20, n = 120) => (Array.isArray(x) ? x.slice(0, max).map((s) => str(s, n)).filter(Boolean) : []);
const int = (x: unknown) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.min(Number(x), 1e10) : 0);

/** Rebuilds a bounded Profile from untrusted input (API routes). Returns null if it is not usable. */
export function sanitizeProfile(x: unknown): Profile | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const name = str(o.name, 80);
  const services = strs(o.services);
  const pf = (o.prefilter ?? {}) as Record<string, unknown>;
  if (!name || !services.length) return null;
  return {
    id: str(o.id, 60) || slug(name),
    custom: true,
    name,
    sector: str(o.sector, 80),
    description: str(o.description, 400),
    team_size: int(o.team_size),
    revenue_eur: int(o.revenue_eur),
    max_contract_eur: int(o.max_contract_eur),
    regions: strs(o.regions, 40, 3),
    remote_ok: Boolean(o.remote_ok),
    certifications: strs(o.certifications),
    not_certified: strs(o.not_certified),
    services,
    excluded_services: strs(o.excluded_services),
    references_by_sector: Object.fromEntries(Object.entries((o.references_by_sector ?? {}) as Record<string, unknown>).slice(0, MAX_SECTORS).map(([k, v]) => [str(k, 60), int(v)])),
    business_units: (Array.isArray(o.business_units) ? o.business_units.slice(0, 6) : []).map((b) => ({ name: str((b as Record<string, unknown>)?.name, 80), scope: str((b as Record<string, unknown>)?.scope, 300) })).filter((b) => b.name),
    prefilter: {
      cpv_prefixes: strs(pf.cpv_prefixes, 30, 8).filter((c) => /^\d+$/.test(c)),
      include_keywords: strs(pf.include_keywords, 20, 60),
      exclude_keywords: strs(pf.exclude_keywords, 20, 60),
      min_days_to_deadline: Math.min(int(pf.min_days_to_deadline) || 5, 30),
    },
  };
}

