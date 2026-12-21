import { analyze, baselineGo, POOL, prefilter } from "@/lib/agent";
import { decisionToTender, getDataset } from "@/lib/data";
import { sanitizeProfile } from "@/lib/profile";
import type { CompanyStats, Tender } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300; // sequential Mistral calls: ~25 notices take about a minute

const MAX_TENDERS = 25;
const LIMIT = 3; // analyses per IP per 10 minutes (each costs ~25 model calls)
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return json({ fallback: true, reason: "no_key" });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return json({ error: "Trop d'analyses récentes. Réessayez dans quelques minutes." }, 429);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Requête invalide." }, 400);
  }
  const profile = sanitizeProfile(body.profile);
  if (!profile) return json({ error: "Profil invalide : un nom et au moins un service sont nécessaires." }, 400);

  const { refDate } = getDataset();
  const passing = POOL.filter((t) => prefilter(t, profile, refDate) === null)
    .sort((a, b) => (a.deadline ?? "9").localeCompare(b.deadline ?? "9"))
    .slice(0, MAX_TENDERS);

  const enc = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => !cancelled && ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      const tenders: Tender[] = [];
      let skipped = 0;
      send({ type: "start", total: passing.length, scanned: POOL.length, titles: passing.map((t) => (t.objet ?? "").slice(0, 110)) });
      try {
        for (let i = 0; i < passing.length && !cancelled; i++) {
          const t = passing[i];
          send({ type: "progress", done: i, total: passing.length, title: (t.objet ?? "").slice(0, 140) });
          try {
            const d = await analyze(key, profile, t, (note) => send({ type: "retry", note }));
            const tender = decisionToTender(profile.id, t, d, baselineGo(t, profile));
            tenders.push(tender);
            send({ type: "tender", done: i + 1, total: passing.length, decision: tender.status });
          } catch (e) {
            const msg = e instanceof Error ? e.message : "erreur";
            if (/Mistral 40[123]/.test(msg)) throw e; // bad key / no plan: stop, do not hammer the API
            skipped++;
            send({ type: "skip", id: t.idweb, note: msg });
          }
        }
        const stats: CompanyStats = {
          scanned: POOL.length,
          prefiltered: POOL.length - passing.length,
          analysed: tenders.length,
          keywordMatches: POOL.filter((t) => baselineGo(t, profile)).length,
          go: tenders.filter((t) => t.decision === "go").length,
          verify: tenders.filter((t) => t.status === "verify").length,
          noGo: tenders.filter((t) => t.decision === "no-go").length,
          byRule: tenders.filter((t) => t.decidedBy === "rule").length,
        };
        send({ type: "done", tenders, stats, skipped });
      } catch (e) {
        send({ type: "error", message: e instanceof Error ? e.message : "erreur" });
      } finally {
        if (!cancelled) ctrl.close();
      }
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
