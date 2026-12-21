# Veille, the TenderWatch front end

Next.js (App Router) + Tailwind + lucide-react, French UI. A morning-briefing view of the agent's pre-computed decisions.
Pages: `/` landing, `/offres`, `/paiement` (simulated), `/bienvenue` (profile builder), `/analyse` (live), `/aujourdhui`, `/avis`, `/entreprise`, `/evaluation`. The tender file is a slide-in drawer.

## Data
| File | Source |
|---|---|
| `data/demo_results.json` | copy of `../data/demo_results.json` (`python run.py export-demo` in the repo root) |
| `data/pool.json` | the 84 notices already extracted in `demo_results.json`, with their text (cut at the 12000 characters the agent reads) |
| `data/agent_spec.json` | `SYSTEM` prompt and constants copied from `tenderwatch/decide.py` (read with `ast`, the Python file is not modified) |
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
cp .env.example .env.local    # optional: add MISTRAL_API_KEY for the chat
npm install
npm run dev                   # http://localhost:3000
```

## Live analysis: `/api/analyse`
`src/lib/agent.ts` ports `decide.py`, `rules.py`, `prefilter.py` and `baseline.py`. It streams NDJSON (`start`, `progress`, `tender`, `retry`, `done`) and stops on a 401/402/403 from Mistral. Companies with no CPV prefix (only free-text services) are filtered by keywords only: the one deliberate difference from the Python pre-filter. Deadlines are compared to the demo date, not to the real clock.

## Chat: `/api/ask`
Server-side only. Context = the selected company profile + its decisions from `demo_results.json` + the documents the visitor ticked.
Model `mistral-small-latest`, 350 tokens max, 10 requests/minute/IP (in memory, so per server instance). No `MISTRAL_API_KEY`: the route answers "chat indisponible en démo".

## Deploy on Vercel
1. Add New, Project, import the GitHub repo.
2. **Root Directory**: `web`.
3. Environment variable `MISTRAL_API_KEY` (optional; only the chat needs it). Deploy.
