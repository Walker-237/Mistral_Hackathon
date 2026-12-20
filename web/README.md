# TenderWatch web front end

A static Next.js + Tailwind site that shows the agent's pre-computed decisions: overview, one page per company
(tender list with a detail panel: reasons with quotes, to-verify list, document checklist, business unit) and the
evaluation results. It makes **no API calls**: every page is generated at build time from JSON files.

## Data
| File | Source |
|---|---|
| `data/demo_results.json` | copy of `../data/demo_results.json` (`python run.py export-demo` in the repo root) |
| `data/meta.json` | company profiles, keyword-baseline answers and the evaluation tables, computed by `scripts/export_web_data.py` from `data/tenders.db`, the labels and `eval/results_*.csv` |

Both are committed, so the site builds without Python or the database. To refresh them after a new pipeline run:

```bash
python run.py export-demo            # repo root
python web/scripts/export_web_data.py
```

## Run locally
```bash
cd web
npm install
npm run dev        # http://localhost:3000
npm run build      # static site in web/out
```

## Deploy on Vercel
1. Vercel dashboard, **Add New, Project**, import the GitHub repo.
2. **Root Directory**: `web`. Framework preset: Next.js (detected). No environment variable is needed.
3. Deploy. The site is a static export (`output: "export"`), so it also works on any static host.

Notes: links are plain anchors on purpose (each page is a complete HTML file), and `trailingSlash` is on, so
`/company/nuageo/` is served from `company/nuageo/index.html` on any host.
