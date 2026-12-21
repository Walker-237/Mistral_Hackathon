import { NextResponse } from "next/server";

export const runtime = "nodejs";

// One small Mistral call at the end of onboarding: the listed services -> CPV prefixes (public procurement codes) the pre-filter will use.
// Key on the server only, bounded input and output, per-IP limit. On any failure the client falls back to its built-in mapping.
const LIMIT = 6;
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t > 60_000)) hits.delete(k);
  return recent.length > LIMIT;
}

const SYSTEM = `Tu connais le vocabulaire commun pour les marchés publics (CPV) de l'Union européenne.
À partir des services d'une entreprise, donne les préfixes CPV qui couvrent ces services dans les avis de marché, avec un libellé court en français.
Règles :
- Préfixe de 2 à 8 chiffres, au niveau le plus utile : 3 à 5 chiffres en général (ex. "909" = services de nettoyage, "90911300" = nettoyage de vitres, "773" = services d'horticulture, "72" = services informatiques).
- Ne donne que des codes de SERVICES ou de FOURNITURES qui correspondent vraiment aux services listés. N'ajoute jamais le code 45 (travaux de construction) sauf si un service est explicitement un métier de travaux (peinture, plâtrerie, maçonnerie…).
- 3 à 8 codes au total, sans doublon.
Réponds uniquement en JSON : {"cpv": [{"code": "909", "label": "Services de nettoyage"}]}`;

export async function POST(req: Request) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return NextResponse.json({ cpv: [] });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return NextResponse.json({ cpv: [] }, { status: 429 });

  let services: string[] = [];
  try {
    const b = (await req.json()) as { services?: unknown };
    if (Array.isArray(b.services)) services = b.services.filter((s): s is string => typeof s === "string").map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 10);
  } catch {
    /* empty */
  }
  if (!services.length) return NextResponse.json({ cpv: [] }, { status: 400 });

  try {
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0,
        max_tokens: 400,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Services : ${services.map((s) => `"${s}"`).join(", ")}` },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return NextResponse.json({ cpv: [] });
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = (JSON.parse(j.choices?.[0]?.message?.content ?? "{}") as { cpv?: unknown }).cpv;
    const out: string[] = [];
    const seen = new Set<string>();
    for (const x of Array.isArray(raw) ? raw : []) {
      const o = (typeof x === "string" ? { code: x, label: "" } : x) as { code?: unknown; label?: unknown };
      const code = String(o?.code ?? "").replace(/\D/g, "");
      if (!/^\d{2,8}$/.test(code) || seen.has(code)) continue;
      if (code.startsWith("45") && !services.some((s) => /travaux|r[ée]novation|peinture|pl[âa]tr|menuiserie|ma[çc]onnerie|plomberie|[ée]lectricit|couverture|isolation|construction|[œo]uvre/i.test(s))) continue;
      seen.add(code);
      const label = typeof o.label === "string" ? o.label.replace(/\s+/g, " ").trim().slice(0, 50) : "";
      out.push(label ? `${code} ${label}` : code);
    }
    return NextResponse.json({ cpv: out.slice(0, 8) });
  } catch {
    return NextResponse.json({ cpv: [] });
  }
}
