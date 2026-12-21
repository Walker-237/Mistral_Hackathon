# Veille, the TenderWatch front end

Next.js (App Router) + Tailwind + lucide-react, French UI. A morning-briefing view of the agent's pre-computed decisions.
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
