import { NextResponse } from "next/server";
import { buildContext, SYSTEM } from "@/lib/chat";
import { profiles } from "@/lib/data";
import type { Profile } from "@/lib/types";

export const runtime = "nodejs";

const LIMIT = 10; // requests per minute per IP (in memory: per server instance, enough to stop casual abuse)
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t > 60_000)) hits.delete(k);
  return recent.length > LIMIT;
}

const str = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
const strs = (x: unknown) => (Array.isArray(x) ? x.slice(0, 20).map((s) => str(s, 120)) : []);

/** A company created in onboarding lives in the visitor's browser; rebuild a bounded profile from it. */
function sanitizeCustom(c: unknown): Profile | null {
  if (!c || typeof c !== "object") return null;
  const o = c as Record<string, unknown>;
  return {
    id: "custom",
    name: str(o.name, 80) || "Votre entreprise",
    sector: str(o.sector, 80),
    description: "",
    team_size: Number(o.team_size) || 0,
    revenue_eur: Number(o.revenue_eur) || 0,
    max_contract_eur: Number(o.max_contract_eur) || 0,
    regions: strs(o.regions),
    remote_ok: Boolean(o.remote_ok),
    references_by_sector: {},
    certifications: strs(o.certifications),
    not_certified: [],
    services: strs(o.services),
    excluded_services: strs(o.excluded_services),
    business_units: [],
  };
}

export async function POST(req: Request) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) {
    return NextResponse.json({ unavailable: true, message: "Chat indisponible en démo : aucune clé Mistral n’est configurée sur ce serveur." });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) {
    return NextResponse.json({ message: "Trop de questions d’un coup. Réessayez dans une minute." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: "Requête invalide." }, { status: 400 });
  }
  const question = str(body.question, 400).trim();
  if (!question) return NextResponse.json({ message: "Posez une question." }, { status: 400 });

  const profile = profiles.find((p) => p.id === body.profileId) ?? sanitizeCustom(body.custom);
  if (!profile) return NextResponse.json({ message: "Entreprise inconnue." }, { status: 400 });

  const context = buildContext(profile, str(body.documents, 600) || "non renseigné");
  try {
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0.2,
        max_tokens: 350,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `CONTEXTE\n${context}\n\nQUESTION : ${question}` },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      return NextResponse.json({ message: res.status === 429 ? "Le service de langage est saturé, réessayez dans un instant." : "Le service de langage a renvoyé une erreur." }, { status: 502 });
    }
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const answer = j.choices?.[0]?.message?.content?.trim();
    return answer ? NextResponse.json({ answer }) : NextResponse.json({ message: "Réponse vide, reformulez la question." }, { status: 502 });
  } catch {
    return NextResponse.json({ message: "Le service de langage ne répond pas. Réessayez dans un instant." }, { status: 504 });
  }
}
