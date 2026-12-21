// Isomorphic: builds a company profile in the same JSON schema as data/profiles/*.json, and validates one received by an API route.
import type { Profile } from "./types";

export type ServicePreset = { label: string; cpv: string[]; kw: string[] };

/** Suggested services, each with the CPV prefixes and keywords the pre-filter will use (same style as data/profiles/*.json). */
export const SERVICE_PRESETS: ServicePreset[] = [
  { label: "Développement web et mobile sur mesure", cpv: ["72"], kw: ["logiciel", "application", "développement", "site web"] },
  { label: "Migration et infogérance cloud", cpv: ["72", "48", "503"], kw: ["cloud", "infogérance", "hébergement"] },
  { label: "Data engineering et IA", cpv: ["72", "73"], kw: ["data", "intelligence artificielle", "données"] },
  { label: "Audit cybersécurité", cpv: ["72"], kw: ["cybersécurité", "sécurité informatique"] },
  { label: "Rénovation second œuvre (peinture, plâtrerie)", cpv: ["4500", "452", "453", "454"], kw: ["rénovation", "peinture", "plâtrerie", "menuiserie"] },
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

/** Words that say nothing about a trade: matching on them flags most notices (e.g. "publics" is in ~70 % of the texts, "service" in ~68 %). */
export const GENERIC = new Set([
  "bâtiment", "bâtiments", "batiment", "batiments", "public", "publics", "publique", "publiques", "service", "services", "prestation", "prestations",
  "travaux", "entretien", "locaux", "remise", "après", "apres", "fourniture", "fournitures", "marché", "marchés", "réalisation", "mission", "missions",
  "construction", "constructions", "aménagement", "aménagements", "opération", "projet", "commande", "gestion", "ensemble", "divers", "autres", "général", "générale", "collectivité", "collectivités", "professionnel", "professionnels", "spécialisé", "spécialisés",
]);

const words = (s: string, keepGeneric = false) => s.toLowerCase().split(/[^a-zà-ÿœ]+/).filter((w) => w.length >= 5 && !STOP.has(w) && (keepGeneric || !GENERIC.has(w)));

/** Free-text service -> CPV prefixes and keywords, so a service typed by hand gets a CPV filter like the presets (e.g. nettoyage -> 909). */
const HINTS: { re: RegExp; cpv: string[]; kw: string[] }[] = [
  { re: /nettoy|propret|m[ée]nage|entretien (des|de) locaux|vitrerie|vitres|d[ée]sinfect/i, cpv: ["909"], kw: ["nettoyage", "propreté", "entretien des locaux"] },
  { re: /gardiennage|surveillance|s[ée]curit[ée] (incendie|priv[ée]e)|agent de s[ée]curit/i, cpv: ["797"], kw: ["gardiennage", "surveillance"] },
  { re: /espaces? verts?|jardin|paysag|[ée]lagage|tonte/i, cpv: ["77"], kw: ["espaces verts", "paysager"] },
  { re: /logiciel|application|d[ée]veloppement|\bweb\b|informatique|cloud|cybers|\bdata\b|donn[ée]es|intelligence artificielle|h[ée]bergement/i, cpv: ["72"], kw: ["logiciel", "informatique"] },
  { re: /peinture|pl[âa]tr|menuiserie|second ?[œo]uvre|r[ée]novation|ma[çc]onnerie|plomberie|[ée]lectricit[ée]|isolation|chauffage|couverture/i, cpv: ["45"], kw: ["rénovation", "peinture", "menuiserie", "plomberie"] },
  { re: /formation|p[ée]dagog/i, cpv: ["80"], kw: ["formation"] },
  { re: /conseil|audit|conduite du changement|strat[ée]gie/i, cpv: ["79"], kw: ["conseil"] },
  { re: /restauration|repas|cantine|traiteur/i, cpv: ["55", "15"], kw: ["restauration", "repas"] },
  { re: /transport|d[ée]m[ée]nagement|livraison/i, cpv: ["60"], kw: ["transport"] },
  { re: /d[ée]chets|collecte des/i, cpv: ["905", "906"], kw: ["déchets"] },
  { re: /imprim|reprographie|impression/i, cpv: ["798"], kw: ["impression"] },
  { re: /traduction|interpr[ée]t/i, cpv: ["795"], kw: ["traduction"] },
  { re: /ascenseur|climatisation|\bcvc\b|maintenance (des|du) /i, cpv: ["50"], kw: ["maintenance"] },
  { re: /architect|ma[iî]trise d.?[œo]uvre|bureau d.?[ée]tudes?|ing[ée]nierie/i, cpv: ["71"], kw: ["maîtrise d'œuvre"] },
  { re: /assurance/i, cpv: ["66"], kw: ["assurance"] },
  { re: /communication|publicit|[ée]v[ée]nement|graphi/i, cpv: ["79"], kw: ["communication"] },
  { re: /blanchisserie|linge/i, cpv: ["983"], kw: ["blanchisserie", "linge"] },
];

export function fromServices(services: string[]): { cpv: string[]; kw: string[] } {
  const cpv = new Set<string>();
  const kw = new Set<string>();
  for (const s of services) {
    for (const h of HINTS) if (h.re.test(s)) { h.cpv.forEach((c) => cpv.add(c)); h.kw.forEach((k) => kw.add(k)); }
    words(s).forEach((w) => kw.add(w));
  }
  return { cpv: [...cpv], kw: [...kw] };
}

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
  /** CPV chips shown at the end of onboarding ("909 Services de nettoyage" or just "909"); the leading digits are the prefix. */
  cpv?: string[];
};

export function buildProfile(f: ProfileForm): Profile {
  const presets = SERVICE_PRESETS.filter((p) => f.services.includes(p.label));
  const typed = f.services.filter((s) => !presets.some((p) => p.label === s));
  const hinted = fromServices(typed);
  const chosen = f.cpv ? [...new Set(f.cpv.map((c) => /^\d{2,8}/.exec(c.trim())?.[0]).filter((c): c is string => Boolean(c)))] : null;
  let cpv = chosen ?? [...new Set([...presets.flatMap((p) => p.cpv), ...hinted.cpv])];
  let kw = [...new Set([...presets.flatMap((p) => p.kw), ...hinted.kw])].slice(0, 14);
  if (!kw.length) kw = [...new Set(typed.flatMap((s) => words(s, true)))].slice(0, 14); // only generic words typed: better than nothing
  cpv = cpv.slice(0, 20);
  // An exclusion is matched as a phrase, plus its own distinctive words (not the ones that also describe the services).
  const exclude = [...new Set(f.excluded.flatMap((e) => [e.toLowerCase(), ...words(e).filter((w) => !kw.some((k) => k.includes(w)))]))].slice(0, 10);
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
/** Profiles saved before the CPV hints existed have no CPV prefix for hand-typed services: derive them here too. */
const cpvOf = (given: string[], services: string[]) => (given.length ? given : fromServices(services).cpv.slice(0, 20));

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
      cpv_prefixes: cpvOf(strs(pf.cpv_prefixes, 30, 8).filter((c) => /^\d+$/.test(c)), services),
      include_keywords: strs(pf.include_keywords, 20, 60).filter((k) => !GENERIC.has(k.toLowerCase())),
      exclude_keywords: strs(pf.exclude_keywords, 20, 60),
      min_days_to_deadline: Math.min(int(pf.min_days_to_deadline) || 5, 30),
    },
  };
}

