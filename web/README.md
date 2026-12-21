# Veille, the TenderWatch front end

Next.js (App Router) + Tailwind + lucide-react, French UI. A morning-briefing view of the agent's pre-computed decisions.
Journey: landing → `/bienvenue` (details) → `/offres` → `/paiement` (simulated, the analysis is locked until it is done) → `/analyse`.

Pages: `/` landing, `/demo` (precomputed results, linked from the footer), `/offres`, `/paiement` (simulated), `/bienvenue` (profile builder), `/analyse` (live), `/aujourdhui`, `/avis`, `/entreprise`, `/evaluation`. The tender file is a slide-in drawer.

## Data
| File | Source |
|---|---|
| `data/demo_results.json` | copy of `../data/demo_results.json` (`python run.py export-demo` in the repo root) |
| `data/agent_spec.json` | extraction and decision prompts + constants copied from `tenderwatch/extract.py` and `decide.py` (read with `ast`, the Python files are not modified) |
| `data/meta.json` | company profiles (from `data/profiles/`), keyword-baseline answers, evaluation tables, computed by `scripts/export_web_data.py` |

Both are committed, so the site builds without Python or the database. To refresh them:

```bash
python run.py export-demo            # repo root
python web/scripts/export_web_data.py
```

Status shown in the UI: **GO** = recommended; **À vérifier** = recommended but the amount is not stated or a quote could not be verified in the notice; **NO-GO** = rejected. The "today" of the demo is the last publication date in the data.

## Run locally
```bash
cd web
cp .env.example .env.local    # add MISTRAL_API_KEY: needed for the live analysis and the chat
npm install
npm run dev                   # http://localhost:3000
```

## Live analysis: `/api/analyse`
`src/lib/boamp.ts` ports `boamp.py` (fetch + normalisation), `src/lib/agent.ts` ports `extract.py`, `decide.py`, `rules.py`, `prefilter.py` and `baseline.py`. The route streams NDJSON events (`fetching`, `fetched`, `filtered`, `progress`, `tender`, `retry`, `skip`, `done`, `error`). Guardrails and their limits are in `src/app/api/analyse/route.ts` (25 notices, 3 runs/browser/day, 10/IP/day, 255 s). Deliberate differences from the Python agent: a company with no CPV prefix (only free-text services) is filtered by keywords only; the 25 notices are chosen by a relevance score (Python has no cap); deadlines are compared to the real clock.

## Test as a new company
1. `cp .env.example .env.local` and set `MISTRAL_API_KEY`, then `npm install && npm run dev`.
2. Open http://localhost:3000 in a fresh browser profile or a private window: no results are shown anywhere until a company exists.
3. Commencer → choose a plan → "Payer (simulation)" → build the profile → watch the analysis (2-4 minutes) → Aujourd'hui.
4. To start over: "Mon entreprise" → "Recommencer à zéro", or clear localStorage (`veille:v3`) and the `veille_runs` cookie to reset the 3 runs per day.

## Chat: `/api/ask`
Server-side only. Context = the selected company profile + its decisions from `demo_results.json` + the documents the visitor ticked.
Model `mistral-small-latest`, 350 tokens max, 10 requests/minute/IP (in memory, so per server instance). No `MISTRAL_API_KEY`: the route answers "chat indisponible en démo".

## Deploy on Vercel
1. Add New, Project, import the GitHub repo.
2. **Root Directory**: `web`.
3. Environment variable `MISTRAL_API_KEY` (needed for the live analysis and the chat). Deploy.

## Mascot and theme

- `VeilleOrb` (`src/components/VeilleOrb.tsx`) is the single mascot component: `<VeilleOrb mood size interactive foundKey nodKey />`. Moods: watching, sleepy, analyzing, worried; one-shot reactions: found (each GO), nod, click. It is `aria-hidden`, never captures pointer events, and under `prefers-reduced-motion` it only blinks.
- All colors are Tailwind tokens in `src/app/globals.css` (sand palette, no hex in components). Two deliberate deviations from the brief for WCAG AA: `muted` is `#6F665C` (the brief's `#7A7066` is 4.37:1 on the page), and accent used as text, links and focus ring is `accent-ink` `#7F5628` (`#B8854C` as text is about 3:1). The active nav pill keeps `#B8854C` with dark text. Green stays on GO badges and the "found" halo only.

## Profile builder notes

- Pre-filter from free text: a hand-typed service is mapped to CPV prefixes and keywords (`fromServices` in `src/lib/profile.ts`, e.g. nettoyage → 909). Generic words (`GENERIC`: publics, service, prestations, travaux, bâtiments…) are never used as keywords, on the client or when the API route re-validates a saved profile.
- Onboarding: every list step has an "Ajouter" input (services, exclusions, certifications, sectors, documents). "Ce que vous ne faites pas" is optional: after the services step, `/api/suggest` makes one small Mistral call (key server-side, 6 req/min/IP, `max_tokens` 200) for 4–6 near-miss exclusions, shown as removable chips. Skipping changes nothing in the decision prompt or rules.
- The "Demandez à Veille" suggestion chips are built from the company's own results.

## Pre-filter (live analysis)

CPV first. At the end of onboarding one small Mistral call (`/api/cpv`) maps the services to CPV prefixes, shown as editable chips and saved in the profile (built-in mapping as fallback). A notice with a code is kept only if the code matches a company prefix; notices with a works code (45…) are dropped unless the company does works. Keywords are a fallback for notices without a code only, and only distinctive ones (`GENERIC` in `src/lib/profile.ts` lists the ignored words: construction, bâtiment, public, travaux, prestation, service, marché…). The "mots-clés" counter on Aujourd'hui uses the same scope logic.
