import { analyze, baselineGo, prefilter, relevance, scope } from "@/lib/agent";
import { BoampError, fetchPage, normalize, type LiveTender, type RawRecord } from "@/lib/boamp";
import { decisionToTender } from "@/lib/data";
import { sanitizeProfile } from "@/lib/profile";
import type { CompanyStats, Tender } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

// ---- guardrails ----
const MAX_TENDERS = 25; // hard cap of notices analysed per run
const RUNS_PER_BROWSER_PER_DAY = 3; // cookie, plus a counter in the browser
const RUNS_PER_IP_PER_DAY = 10; // backstop against cleared cookies (in memory: per server instance)
const MAX_RECORDS = 2000; // BOAMP notices read per run (same as the Python fetcher)
const DAYS = 7;
const TIME_BUDGET_MS = 255_000; // stop cleanly before the function limit and return what was judged
const COOKIE = "veille_runs";

const ipRuns = new Map<string, { day: string; n: number }>();
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (code: string, message: string, status: number) => json({ error: { code, message } }, status);

export async function POST(req: Request) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return fail("no_key", "L’analyse en direct n’est pas disponible : aucune clé Mistral n’est configurée sur ce serveur.", 503);

  const day = new Date().toISOString().slice(0, 10);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{4}-\\d{2}-\\d{2}):(\\d+)`));
  const used = m && m[1] === day ? Number(m[2]) : 0;
  const quotaMsg = `Limite atteinte : ${RUNS_PER_BROWSER_PER_DAY} analyses par jour et par navigateur. Revenez demain, ou ouvrez le mode démo.`;
  if (used >= RUNS_PER_BROWSER_PER_DAY) return fail("quota", quotaMsg, 429);
  const ipEntry = ipRuns.get(ip);
  if (ipEntry && ipEntry.day === day && ipEntry.n >= RUNS_PER_IP_PER_DAY) return fail("quota", "Trop d’analyses depuis cette connexion aujourd’hui. Revenez demain, ou ouvrez le mode démo.", 429);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("bad_request", "Requête invalide.", 400);
  }
  const profile = sanitizeProfile(body.profile);
  if (!profile) return fail("bad_request", "Profil invalide : un nom et au moins un service sont nécessaires.", 400);

  // BOAMP first, before anything is counted: if it is down the visitor loses no run.
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
  let first: RawRecord[];
  try {
    first = await fetchPage(since, 0);
  } catch (e) {
    return fail("boamp", `${e instanceof Error ? e.message : "BOAMP injoignable"}. Aucune analyse n’a été comptée, réessayez dans quelques minutes.`, 502);
  }

  ipRuns.set(ip, { day, n: (ipEntry?.day === day ? ipEntry.n : 0) + 1 });
  const secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const cookie = `${COOKIE}=${day}:${used + 1}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;

  const enc = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => {
        if (!cancelled) ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      };
      const started = Date.now();
      try {
        // 1. read the last 7 days of notices
        const records = [...first];
        send({ type: "fetching", records: records.length });
        let offset = first.length;
        while (first.length === 100 && records.length < MAX_RECORDS && !cancelled) {
          let page: RawRecord[];
          try {
            page = await fetchPage(since, offset);
          } catch {
            send({ type: "note", text: "BOAMP a cessé de répondre : l’analyse continue avec les avis déjà lus." });
            break;
          }
          records.push(...page);
          offset += page.length;
          send({ type: "fetching", records: records.length });
          if (page.length < 100) break;
        }
        const seen = new Set<string>();
        const notices: LiveTender[] = [];
        for (const r of records) {
          const t = normalize(r);
          if (t && !seen.has(t.idweb)) {
            seen.add(t.idweb);
            notices.push(t);
          }
        }
        send({ type: "fetched", scanned: notices.length });

        // 2. pre-filter with the new profile (CPV, keywords, deadline, zone), keep the 25 most relevant
        const now = Date.now();
        const passing = notices.filter((t) => prefilter(t, profile, now) === null);
        const picked = passing
          .map((t) => ({ t, score: relevance(t, profile) }))
          .sort((a, b) => b.score - a.score || (a.t.deadline ?? "9").localeCompare(b.t.deadline ?? "9"))
          .slice(0, MAX_TENDERS)
          .map((x) => x.t);
        send({ type: "filtered", scanned: notices.length, passed: passing.length, retained: picked.length });

        // 3. extraction + decision, sequential
        const tenders: Tender[] = [];
        let skipped = 0;
        let streak = 0;
        let partial = false;
        for (let i = 0; i < picked.length && !cancelled; i++) {
          if (Date.now() - started > TIME_BUDGET_MS) {
            partial = true;
            break;
          }
          const t = picked[i];
          send({ type: "progress", done: i, total: picked.length, title: (t.objet ?? "").slice(0, 140) });
          try {
            const { decision } = await analyze(key, profile, t, (note) => send({ type: "retry", note }));
            const tender = decisionToTender(profile.id, t, decision, baselineGo(t, profile));
            tenders.push(tender);
            streak = 0;
            send({ type: "tender", done: i + 1, total: picked.length, tender });
          } catch (e) {
            const msg = e instanceof Error ? e.message : "erreur";
            if (/Mistral 40[123]/.test(msg)) throw e; // bad key / no plan: stop, do not hammer the API
            skipped++;
            if (++streak >= 4) throw new Error("Mistral ne répond plus après plusieurs essais.");
            send({ type: "skip", id: t.idweb, note: msg });
          }
        }
        const stats: CompanyStats = {
          scanned: notices.length,
          prefiltered: notices.length - passing.length,
          analysed: tenders.length,
          keywordMatches: notices.filter((t) => scope(t, profile) === null).length, // same logic as the pre-filter: CPV first, distinctive keywords otherwise
          go: tenders.filter((t) => t.decision === "go").length,
          verify: tenders.filter((t) => t.status === "verify").length,
          noGo: tenders.filter((t) => t.decision === "no-go").length,
          byRule: tenders.filter((t) => t.decidedBy === "rule").length,
        };
        send({ type: "done", stats, skipped, partial });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "erreur";
        const code = e instanceof BoampError ? "boamp" : /Mistral 401|Mistral 403/.test(msg) ? "mistral_auth" : /Mistral 402/.test(msg) ? "mistral_billing" : /Mistral/.test(msg) ? "mistral" : "internal";
        const text: Record<string, string> = {
          boamp: "BOAMP ne répond pas.",
          mistral_auth: "La clé Mistral du serveur est refusée.",
          mistral_billing: "Le compte Mistral du serveur n’a pas de plan actif ou plus de crédit.",
          mistral: "Mistral est indisponible ou saturé pour le moment.",
          internal: "Erreur inattendue pendant l’analyse.",
        };
        send({ type: "error", code, message: `${text[code]} (${msg})` });
      } finally {
        if (!cancelled) ctrl.close();
      }
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no", "Set-Cookie": cookie },
  });
}
