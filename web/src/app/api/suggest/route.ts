import { NextResponse } from "next/server";

export const runtime = "nodejs";

// One small Mistral call at onboarding: likely near-miss exclusions for the services the visitor just typed.
// The key stays on the server. Bounded input, bounded output (max_tokens), per-IP limit; any failure returns no suggestion.
const LIMIT = 6; // requests per minute per IP (in memory, per instance)
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t > 60_000)) hits.delete(k);
  return recent.length > LIMIT;
}

const SYSTEM = `Tu aides une entreprise française à décrire ce qu'elle ne fait PAS, pour éviter les faux positifs dans la veille des appels d'offres publics.
À partir de la liste de ses services, propose 4 à 6 prestations voisines qu'une entreprise de ce métier ne propose probablement pas, mais qu'on confond souvent avec son métier dans un avis (variantes spécialisées, métiers proches, fournitures, gros travaux).
Exemple : services "Nettoyage de locaux" -> "nettoyage hospitalier", "nettoyage industriel", "nettoyage de vitres en hauteur", "désinfection des réservoirs", "fourniture de produits d'entretien".
Chaque proposition fait 2 à 5 mots, en minuscules, sans verbe, et ne répète aucun service de la liste.
Réponds uniquement en JSON : {"exclusions": ["...", "..."]}`;

export async function POST(req: Request) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return NextResponse.json({ suggestions: [] });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return NextResponse.json({ suggestions: [] }, { status: 429 });

  let services: string[] = [];
  try {
    const b = (await req.json()) as { services?: unknown };
    if (Array.isArray(b.services)) services = b.services.filter((s): s is string => typeof s === "string").map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 10);
  } catch {
    /* empty */
  }
  if (!services.length) return NextResponse.json({ suggestions: [] }, { status: 400 });

  try {
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0.3,
        max_tokens: 200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Services : ${services.map((s) => `"${s}"`).join(", ")}` },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return NextResponse.json({ suggestions: [] });
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = (JSON.parse(j.choices?.[0]?.message?.content ?? "{}") as { exclusions?: unknown }).exclusions;
    const have = new Set(services.map((s) => s.toLowerCase()));
    const out: string[] = [];
    for (const x of Array.isArray(raw) ? raw : []) {
      if (typeof x !== "string") continue;
      const s = x.replace(/\s+/g, " ").trim().replace(/[.;,]$/, "").slice(0, 50);
      if (s.length >= 3 && !have.has(s.toLowerCase()) && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
    }
    return NextResponse.json({ suggestions: out.slice(0, 6) });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
