# TenderWatch

An AI agent that reads French public tenders (BOAMP) and tells an SME **which ones to answer**, why, who should handle them and what to submit. Built on the Mistral API.

## Problem
Hundreds of tender notices are published every day. Keyword alerts catch the topic but ignore eligibility, so SMEs
either miss opportunities or spend hours on notices they cannot win: a missing certification, too few references,
a service they do not offer.

## Solution
For each company profile, TenderWatch returns a **go / no-go with factual reasons**, routes each "go" to a business
unit and lists the documents to submit. Results are shown in a Streamlit dashboard.

## Architecture
```mermaid
flowchart LR
    A[BOAMP open data API] --> B[(SQLite<br/>new notices only)]
    B --> C{Pre-filter per profile<br/>CPV, keywords,<br/>deadline, region}
    C -- rejected --> R[stored with its reason]
    C -- kept --> D[Mistral: extraction to JSON<br/>once per tender]
    D --> E[Mistral: go / no-go<br/>vs company profile]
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

Mistral calls are sequential and throttled, with backoff on rate limits; token usage and estimated cost are logged per run.

## Evaluation method
- **50 (profile, tender) pairs** of real BOAMP notices: for each of the 5 profiles, 7 plausible tenders, 2 borderline
  ones picked by hand (right sector, but a mismatch on certification, region, excluded service or lot scope) and 1 random.
- **Blind hand labels**: the labeling sheet shows the profile and the notice facts, never any model output.
- **Agent vs keyword baseline** (profile keywords in the object or text, minus exclusion keywords).
- Metrics: agreement rate overall and per profile, go precision and recall, confusion matrices, every error with both reasons.
- The pre-filter is bypassed, so this measures the decision itself, not the pre-filter's recall.
- The notices are snapshotted (contact details removed) in `data/eval_tenders.json`, so the run is reproducible.

## Results
_Pending: the evaluation has not been run yet._

## Limits
- **DCE/RC not read.** Only the BOAMP notice is analysed. Detailed eligibility often lives in the consultation rules on the buyer's platform; unstated requirements are treated as unknown, not blocking.
- **Missing CPV codes.** About 8% of notices (766 of 9,281 in a 45-day sample) yield no CPV code; the pre-filter then relies on keywords in the object.
- Profiles are fictional, labels come from one person, and 50 pairs is a small sample. Borderline cases were picked by hand.
- Corrective notices are new records and are not linked to the original.
- The pre-filter can drop a relevant tender.

## Next steps
Read the DCE/RC documents; draft the technical response; compare with past answered tenders; multi-company SaaS.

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

Evaluation:
```bash
python -m eval.make_labeling_sheet   # open data/labeling_sheet.html, label, download labels.csv into data/
python run.py eval                   # writes eval/results.md and eval/results.csv
```

### Public demo (Streamlit Community Cloud)
1. `python run.py` then `python run.py export-demo`, and commit `data/demo_results.json`.
2. Create an app from the repo with `dashboard.py` as entry point.
3. In the app secrets, set `DEMO_MODE = "1"` (see `.streamlit/secrets.toml.example`). No API key is needed.
