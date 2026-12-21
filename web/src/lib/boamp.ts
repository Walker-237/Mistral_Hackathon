// Server only. Port of tenderwatch/boamp.py: live fetch from the BOAMP open data API (OpenDataSoft v2.1, no key) and normalisation.
export const BOAMP_URL = "https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records";
const PAGE = 100;
const MAX_TEXT = 24000;

export type RawRecord = Record<string, unknown>;

export type LiveTender = {
  idweb: string;
  dateparution: string | null;
  objet: string | null;
  buyer: string | null;
  dept: string | null;
  deadline: string | null;
  url: string | null;
  cpv: string | null;
  text: string;
  extraction?: Record<string, unknown>;
};

export class BoampError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One page of notices ("appel d'offres") published on/after `since`, newest first. Retried on 429/5xx. */
export async function fetchPage(since: string, offset: number): Promise<RawRecord[]> {
  const params = new URLSearchParams({
    limit: String(PAGE),
    offset: String(offset),
    where: `dateparution >= "${since}" AND nature = "APPEL_OFFRE"`,
    order_by: "dateparution desc",
  });
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${BOAMP_URL}?${params}`, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
      if (res.ok) return ((await res.json()) as { results?: RawRecord[] }).results ?? [];
      last = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) {
      last = e instanceof Error ? e.message : "réseau";
    }
    await sleep(1000 * attempt);
  }
  throw new BoampError(`BOAMP injoignable (${last})`);
}

const CONTACT_KEY = /mail|contact|fax|^tel|telephone|^mel$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?<!\d)(?:\+33[ .\-]?(?:\(0\))?|0)[1-9](?:[ .\-]?\d{2}){4}(?!\d)/g;

/** scrub(): drop contact keys, redact emails and phone numbers, so they are never sent to the model. */
function scrub(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(scrub);
  if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).filter(([k]) => !CONTACT_KEY.test(k)).map(([k, v]) => [k, scrub(v)]));
  if (typeof node === "string") return node.replace(EMAIL, "[email]").replace(PHONE, "[tel]");
  return node;
}

function flatten(node: unknown, path: string[] = [], lines: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((v) => flatten(v, path, lines));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("@")) continue;
      flatten(v, k === "#text" ? path : [...path, k.split(":").pop()!], lines);
    }
  } else if (node !== "" && node !== null && node !== undefined) lines.push(`${path.slice(-2).join(".")}: ${node}`);
  return lines;
}

function find(node: unknown, key: string): unknown {
  if (Array.isArray(node)) {
    for (const v of node) {
      const r = find(v, key);
      if (r !== undefined && r !== null) return r;
    }
  } else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (key in o) return o[key];
    for (const v of Object.values(o)) {
      const r = find(v, key);
      if (r !== undefined && r !== null) return r;
    }
  }
  return null;
}

function cpvOf(donnees: unknown): string | null {
  let cpv = find(donnees, "classPrincipale");
  if (cpv === null) {
    const main = find(donnees, "cac:MainCommodityClassification");
    cpv = main ? find(main, "cbc:ItemClassificationCode") : null;
  }
  if (Array.isArray(cpv)) cpv = cpv[0] ?? null;
  if (cpv && typeof cpv === "object") cpv = (cpv as Record<string, unknown>)["#text"];
  return cpv ? String(cpv) : null;
}

export function normalize(rec: RawRecord): LiveTender | null {
  if (!rec.idweb) return null;
  let donnees: unknown = {};
  try {
    donnees = typeof rec.donnees === "string" ? JSON.parse(rec.donnees) : (rec.donnees ?? {});
  } catch {
    donnees = {};
  }
  donnees = scrub(donnees);
  const text = [...new Set(flatten(donnees))].join("\n").slice(0, MAX_TEXT);
  const dept = rec.code_departement;
  const objet = (rec.objet as string) ?? null;
  const buyer = (rec.nomacheteur as string) ?? null;
  return {
    idweb: String(rec.idweb),
    dateparution: (rec.dateparution as string) ?? null,
    deadline: (rec.datelimitereponse as string) ?? null,
    objet,
    buyer,
    dept: Array.isArray(dept) ? dept.join(",") : ((dept as string) ?? ""),
    cpv: cpvOf(donnees),
    url: (rec.url_avis as string) ?? null,
    text: `OBJET: ${objet}\nACHETEUR: ${buyer}\n${text}`,
  };
}
