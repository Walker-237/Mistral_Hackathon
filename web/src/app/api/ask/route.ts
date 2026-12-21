import { NextResponse } from "next/server";
import { buildContext, SYSTEM } from "@/lib/chat";
import { profiles } from "@/lib/data";
import { sanitizeProfile } from "@/lib/profile";
import type { Tender } from "@/lib/types";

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

/** Decisions the visitor got from their own analysis: rebuild bounded Tender objects from untrusted input. */
function sanitizeTenders(x: unknown): Tender[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).map((o: Record<string, unknown>) => ({
    id: str(o.id, 20), key: "", profileId: "custom", title: str(o.title, 160), buyer: str(o.buyer, 100), dept: str(o.dept, 30),
    deadline: typeof o.deadline === "string" ? o.deadline.slice(0, 25) : null, url: null,
    decision: o.decision === "go" ? "go" : "no-go", status: o.status === "go" || o.status === "verify" ? o.status : "nogo", statusWhy: null,
    confidence: o.confidence === "high" || o.confidence === "medium" ? o.confidence : "low", decidedBy: "llm", purchaseType: null,
    reasons: (Array.isArray(o.reasons) ? o.reasons.slice(0, 4) : []).map((r: Record<string, unknown>) => ({ text: str(r?.text, 220), source: null, quote: null, unverified: false })),
    toVerify: (Array.isArray(o.toVerify) ? o.toVerify.slice(0, 5) : []).map((v) => str(v, 120)),
    businessUnit: null, checklist: (Array.isArray(o.checklist) ? o.checklist.slice(0, 12) : []).map((v) => str(v, 100)),
    amountEur: typeof o.amountEur === "number" ? o.amountEur : null, location: null, duration: null, keywordMatch: false,
  })) as Tender[];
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

  const custom = sanitizeProfile(body.custom);
  const profile = custom ?? profiles.find((p) => p.id === body.profileId);
  if (!profile) return NextResponse.json({ message: "Entreprise inconnue." }, { status: 400 });

  const context = buildContext(profile, str(body.documents, 600) || "non renseigné", custom ? sanitizeTenders(body.decisions) : undefined);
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
