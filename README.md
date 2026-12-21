# Veille

**Live demo: https://mistral-hackathon-kohl.vercel.app/**

Veille reads this week's French public tenders (BOAMP) and tells an SME **which ones to answer**, why, who should handle them and what to submit. Built on the Mistral API.

![Veille, the "Aujourd'hui" morning briefing (demo mode, fictional company)](docs/aujourdhui.png)

*The Python package keeps its original folder name, `tenderwatch/`.*

## Problem
Hundreds of tender notices are published every day. Keyword alerts catch the topic but ignore eligibility, so SMEs
either miss opportunities or spend hours on notices they cannot win: a missing certification, too few references,
a service they do not offer.

## Solution
For each company profile, Veille returns a **go / no-go with factual reasons**, routes each "go" to a business
unit and lists the documents to submit. Results are shown in the Veille web app (live demo above); a Streamlit dashboard remains for local use.

## Architecture
```mermaid
flowchart LR
    A[BOAMP open data API] --> B[(SQLite<br/>new notices only)]
    B --> C{Pre-filter per profile<br/>CPV code, deadline, region}
    C -- rejected --> R[stored with its reason]
    C -- kept --> D[Mistral: extraction to JSON<br/>once per tender]
    D --> X{Deterministic rules<br/>area, amount cap}
    X -- fails --> R2[no-go with its reason]
    X -- passes --> E[Mistral: go / no-go<br/>vs company profile]
    P[/5 company profiles<br/>JSON/] --> C
    P --> E
    E -- go --> F[business unit<br/>+ document checklist]
    E --> G[Streamlit dashboard]
    F --> G
    G -. export-demo .-> H[demo_results.json<br/>public demo, no API]
```

| Path | Role |
|---|---|
| `run.py` | single entry point: pipeline + dashboard, `check`, `eval`, `export-demo` |
| `tenderwatch/` | ingestion, pre-filter, extraction, decision, keyword baseline, Mistral client, storage |
| `data/profiles/` | 5 fictional SMEs: IT services, construction, cleaning, training/consulting, catering |
| `eval/` | blind labeling sheet builder and evaluation script |
| `web/` | "Veille": Next.js front end, a morning briefing on the pre-computed results (deploys on Vercel) |

Mistral calls are sequential and throttled, with backoff on rate limits; token usage and estimated cost are logged per run.

Two rules never go through the model: a company that only works on site gets a no-go when none of the notice's
departments is covered (applied before extraction), and a stated amount above the company's cap gets a no-go
(applied after extraction). An unknown amount is never blocking: it is listed as "to verify".

Each decision first classifies what is bought (service, licence/supply, works), cites the notice or the profile for every
reason (quotes that cannot be found are flagged), lists what must be checked in the RC, and carries a high / medium / low
confidence.

## Iterations
Changes made after reading the output of a 3-tender test on live notices outside the evaluation set, before any
evaluation run.

| What failed | What changed |
|---|---|
| A purchase of software **licences and subscriptions** got "go": the topic matched, but it is not a service the company sells. | The prompt classifies the purchase first (service, licence/supply, works) and rejects what the company does not sell. |
| A reason claimed **application development** for a hospital **building** project. | Every reason must quote the notice or the profile; the code checks the quote and flags it if absent. The decision step now receives the notice text, not only the extraction. |
| Requirements deferred to the RC were treated as if absent. | They are listed as "to verify", enforced in code when the model leaves the list empty. |
| Asked for 2 to 4 reasons, the model padded with an irrelevant one. | 1 to 4 reasons, only those that support the decision. |
| Confidence of 0.95 and 1.0 on thin notices. | Three levels; forced to "low" when the notice is short or participation conditions are in the RC. |
| The building project passed the pre-filter because its title contains "développement". | CPV code first; keywords only when the notice has no code. |

After the first evaluation on 50 hand-labeled pairs (which means these fixes were chosen after seeing that test set):

| What failed | What changed |
|---|---|
| The agent said "go" for on-site services in departments the company does not cover, even inventing "covered region". It was never given the department. | The notice's department codes are passed to the decision step, and a deterministic area rule runs before the model. |
| The agent said "go" on contracts of 3.5 M€ and 80 M€ for companies capped at 600 k€ and 250 k€, although the amount had been extracted correctly. | Deterministic cap rule on the extracted amount; unknown amounts are only flagged "to verify". |

After a **live test with a new company** (a cleaning SME, departments 69/01/38, on the notices of the last 7 days). The decision prompt and rules were not touched:

| What failed | What changed |
|---|---|
| The pre-filter matched generic words taken from multi-word services ("bâtiments", "publics", "service", "prestations"): 1,566 of 1,818 notices "contained the keywords", and the notices that passed were construction works, so no cleaning tender was ever judged. | CPV first: at the end of onboarding one Mistral call maps the services to CPV prefixes (e.g. nettoyage → 909), shown as editable chips and saved in the profile. Works notices (CPV 45) are dropped unless the company does works. Keywords are only a fallback for notices without a code, and only distinctive ones (generic words are ignored). The "keywords" counter uses the same logic. |
| *After the fix:* 49 notices were in scope, 47 of them cleaning (CPV 909), but only 2 are in 69/01/38 this week (the rest are out of zone). Both were judged GO at low confidence. | One of them, the cleaning and disinfection of **drinking-water tanks**, is not "nettoyage de locaux": it matched on the word "nettoyage". This is why the optional **"Ce que vous ne faites pas"** onboarding step exists: Mistral suggests likely near-misses (e.g. "désinfection des réservoirs") that the user can keep, and they are passed to the agent as excluded services. If the step is skipped the agent behaves as before. |

## Evaluation method
- **Development set, 50 (profile, tender) pairs** of real BOAMP notices: for each of the 5 profiles, 7 plausible tenders,
  2 borderline ones picked by hand (right sector, but a mismatch on certification, region, excluded service or lot scope)
  and 1 random.
- **Hold-out set, 20 new pairs** (4 per profile) never seen by the agent or the labeler: 3 candidates per profile selected by
  rule (matching CPV code and area, profile keyword in the title) plus 1 random one. Selection used no model output.
- **Blind hand labels**: the labeling sheet shows the profile and the notice facts, never any model output.
- **Compared with** a keyword baseline (profile keywords in the title or text, minus exclusion keywords) and with an "always no-go" answer, which is the bar that matters when most tenders are no-go.
- Metrics: agreement rate overall and per profile, go precision and recall, confusion matrices, every error with both reasons.
- The pre-filter is bypassed, so this measures the decision itself, not the pre-filter's recall.
- The notices are snapshotted (contact details removed) in `data/eval_tenders.json`, so the run is reproducible.

## Results
Three label sets, from one labeler, produced differently. They are not interchangeable.

| Set | How the labels were made | Pairs (go / no-go) |
|---|---|---|
| **Development v1** | Blind: the sheet showed the profile and the notice, no model output. Done quickly, reasons mostly generic. | 50 (13 / 37) |
| **Development v2** | The same labeler **revised v1 after seeing the agent's disagreements**: 9 of the 13 GO labels were reversed to no-go. Not independent of the agent. | 50 (4 / 46) |
| **Hold-out** | Blind, on 20 new pairs, before any agent output. The agent, rules and prompt were frozen. **The only clean test.** | 20 (8 / 12) |
| **Hold-out, rater 2** | _Pending: a second, independent labeler on the same 20 pairs, with a written reason for each label._ | 20 (pending) |

**Agreement with the labels**

| Set | Always no-go | Keyword baseline | Agent |
|---|---|---|---|
| Development v1 | 74% (37/50) | 28% (14/50) | 74% (37/50) |
| Development v2 | 92% (46/50) | 30% (15/50) | 92% (46/50) |
| **Hold-out** | **60% (12/20)** | **55% (11/20)** | **50% (10/20)** |
| Hold-out, rater 2 | _pending_ | _pending_ | _pending_ |

The agent before the error analysis scored 58% on v1 and 76% on v2. The development scores come from a system tuned on
that same set; they show the effect of the fixes, not expected accuracy.

**What the agent says "go" to**

| Set | Keyword baseline: go answers, precision, recall | Agent: go answers, precision, recall |
|---|---|---|
| Development v1 | 39, 21%, 62% (8 of 13) | 4, 50%, 15% (2 of 13) |
| Development v2 | 39, 10%, 100% (4 of 4) | 4, 50%, 50% (2 of 4) |
| **Hold-out** | 15, 47%, 88% (7 of 8) | 6, 33%, 25% (2 of 8) |
| Hold-out, rater 2 | _pending_ | _pending_ |

**Reading these honestly**
- **The agent is conservative.** It says "go" on 4 of 50 and 6 of 20 tenders, where the keyword alert says "go" on 39 of 50
  and 15 of 20. It removes most of the noise a keyword alert produces: on the hold-out, 4 false GOs against 8.
- **Its recall is low.** It finds 2 of the 8 GOs on the hold-out. On a task where missing a tender costs more than
  reading one, the keyword baseline is the better recall tool.
- **It did not beat "always no-go" on agreement.** It ties on the development set (both versions) and is below on the
  hold-out (50% against 60%).
- **The labeling criterion looks inconsistent with the profiles.** On the hold-out, all 6 tenders labeled GO that the
  agent rejected have an explicit blocker in the profile or the notice (my reading of the text the agent cited): a 1.6 M€ contract for a 500 k€ cap, structural
  works the construction firm excludes, supplies for a training firm, food supply without cooking, a lot reserved to
  work-integration organisations. The labeler seems to have judged "plausible sector" more than "this company
  qualifies". Reasons were recorded for 3 of the 20 hold-out labels, so this cannot be verified. A second labeler is the fix.
- **Small samples.** 20 pairs and 8 GOs: one pair moves a score by 5 points.
- **A share of the agreement comes from rules, not the model.** The area and amount rules decided 30 of 50 development
  pairs and 7 of 20 hold-out pairs.

Full per-profile tables, confusion matrices and every disagreement with the agent's reasons are in
`eval/results.md` (original run), `eval/results_after_fixes.md` (v1 and v2 side by side) and `eval/results_holdout.md`.

## Limits
- **DCE/RC not read.** Only the BOAMP notice is analysed. Detailed eligibility often lives in the consultation rules on the buyer's platform; unstated requirements are treated as unknown, not blocking.
- **Missing CPV codes.** About 8% of notices (766 of 9,281 in a 45-day sample) yield no CPV code; the pre-filter then relies on keywords in the object.
- Profiles are fictional, **labels come from one person**, and the samples are small (50 and 20 pairs). Borderline cases were picked by hand.
- The amount rule compares the extracted total with the company's cap; a multi-year framework agreement or a total split in lots can be misread (lots under the cap are flagged "to verify" instead of blocking).
- The area rule relies on BOAMP department codes, which are not always the place of execution.
- Corrective notices are new records and are not linked to the original.
- The pre-filter trusts the main CPV code, so a relevant tender filed under an unexpected code is dropped.
- A verified quote proves the words exist, not that the reasoning drawn from them is right.

## Next steps
1. **Second independent labeler** on the hold-out (`data/holdout_labeling_sheet_rater2.html`), with a written reason for
   each label, then inter-rater agreement. Without it, the scores above measure one person's convention.
2. **Ranking or scoring instead of binary go / no-go.** A tender fits a profile to a degree; a score with its reasons
   would let a company sort its morning list and would recover the recall a hard no-go throws away.
3. **Read the RC/DCE documents.** Most eligibility details, and the amounts, live there; today they are only flagged "to verify".
4. Later: draft the technical response, compare with past answered tenders, multi-company SaaS.

## How to run
```bash
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # then set MISTRAL_API_KEY (macOS/Linux: cp)
python run.py check               # verifies the key with one tiny call
python run.py                     # fetch, analyse, open the dashboard (http://localhost:8501)
```
Test on a few tenders first: `python run.py --days 3 --profile nuageo --limit 3`.

Evaluation (the agent's answers are cached per code and prompt version, so re-scoring is free):
```bash
python -m eval.make_labeling_sheet   # open data/labeling_sheet.html, label, download labels.csv into data/
python run.py eval --labels data/labels.csv data/labels_v2.csv          # writes eval/results_after_fixes.md
python run.py eval --labels data/holdout_labels.csv --tenders data/holdout_tenders.json --tag holdout
# second labeler: data/holdout_labeling_sheet_rater2.html -> data/holdout_labels_rater2.csv, then pass both files to --labels
```

### Front end ("Veille", Next.js)
`web/` is a separate Next.js + Tailwind + Framer Motion app in French, built as a morning briefing rather than a dashboard.
The main journey is a **live simulation for a brand-new company**: landing `/` → profile builder `/bienvenue` (company details) → plans `/offres` (fictional prices) →
simulated checkout `/paiement` (prefilled test card, nothing entered or stored) → live analysis `/analyse` → `/aujourdhui`.
A new visitor sees no results at all. The 5 fictional companies and their precomputed results sit behind a discreet
"Mode démo" link in the footer (`/demo`), clearly labelled as not a live analysis. The Python agent, its prompt, rules and
evaluation are untouched.

- **Run**: `cd web && npm install && npm run dev` (http://localhost:3000). For the live analysis, put `MISTRAL_API_KEY` in `web/.env.local` (see `web/.env.example`).
- **Live analysis (`/api/analyse`)**, all server-side, streamed to the browser as progress events:
  1. Fetch the last 7 days of BOAMP "appel d'offres" notices (same API and query as `tenderwatch/boamp.py`, up to 2000 notices, contact data scrubbed).
  2. Pre-filter with the new profile: same CPV-first / keyword-fallback / deadline / zone rules as `prefilter.py`. The survivors are ranked by relevance (longest CPV prefix match, keywords in the title, keywords in the text) and the **top 25** are kept.
  3. For each, sequentially with backoff: extraction (`extract.py` prompt), then decision (`decide.py`: zone rule, amount rule, then the model).
  The prompts are **not retyped**: `web/scripts/export_web_data.py` copies them out of `tenderwatch/extract.py` and `decide.py` into `web/data/agent_spec.json` (read with `ast`, the Python files are not modified or imported).
  Results are stored in the browser (localStorage) under that company; a second company gets its own run.
- **Guardrails**: hard cap of 25 notices per run; 3 runs per browser per day (counted in localStorage and in an HttpOnly cookie, plus 10 per IP per day in memory as a backstop: cookies can be cleared and the in-memory counter resets on a cold start, so this is a soft limit); a 255 s time budget (the run stops cleanly and keeps what was judged); explicit error states for BOAMP down (nothing is counted), Mistral key refused, no credit, saturated, or no key at all; the key is read on the server only.
- **Chat ("Demandez à Veille")**: `/api/ask` calls Mistral with the selected company and its decisions as context. 10 requests per minute per IP, 350 output tokens max.
- **Deploy on Vercel**: import the repo, **Root Directory** `web`, env var `MISTRAL_API_KEY`, deploy. `/api/analyse` sets `maxDuration = 300`, which needs a Vercel plan that allows it.
- **Limits**: a run is roughly 2 model calls per notice, so about 2-4 minutes and a few cents at list price; only the 25 most relevant notices are judged, not everything the pre-filter lets through; there is no BOAMP key or caching, each run re-reads BOAMP; a profile built in the builder gets one generic business unit; plans and checkout do nothing.

See `web/README.md` for the data files.

### Live demo (Vercel)
https://mistral-hackathon-kohl.vercel.app/ runs the `web/` app (Root Directory `web`, env var `MISTRAL_API_KEY` on the server only). The main journey is the live analysis for a new company, within the guardrails above. The "Mode démo" link in the footer opens 5 fictional companies on pre-computed results, which never call Mistral:
those are 85 decisions on 562 notices published 13-16 December 2026 (19 GO), saved with `python run.py export-demo`. They are raw agent outputs: they are **not** part of the evaluation and have not been reviewed by hand.
