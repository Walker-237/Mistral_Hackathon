# TenderWatch

An AI agent that monitors French public tenders (BOAMP) and tells an SME **which ones to answer**, why, who should handle them and what to submit.
Built with the Mistral API for the Mistral Applied AI Hackathon.

## Problem
BOAMP publishes ~700 notices a day. SMEs either miss opportunities or waste days reading notices they cannot win
(missing certification, not enough references, wrong sector). Keyword alerts catch the topic but ignore eligibility.

## Approach
1. **Ingest**: daily fetch from the BOAMP open-data API (OpenDataSoft, no key), stored in SQLite; known notices are skipped.
2. **Pre-filter** (no LLM, per profile): CPV prefixes / keywords in the object, deadline margin, department.
3. **Extraction** (Mistral, JSON mode, once per tender): object, buyer, deadline, value, lots, required certifications / revenue / references, required documents.
4. **Go / no-go** (Mistral, per profile): compares the extraction to the company profile, with factual reasons and a confidence.
5. **Routing + checklist**: a "go" is routed to a business unit and gets an ordered list of documents to submit.
6. **Dashboard** (Streamlit): per company, go/no-go badge, reasons, business unit, deadline, checklist, extracted JSON.

```
run.py                one-command entry (pipeline + dashboard, or `eval`)
dashboard.py          Streamlit UI
tenderwatch/          boamp.py prefilter.py extract.py decide.py baseline.py pipeline.py db.py llm.py config.py
data/profiles/*.json  5 fictional SME profiles (IT services, construction, cleaning, training, catering)
data/eval_tenders.json  the 50 raw BOAMP records used for evaluation
data/labels.csv       hand labels (profile_id, idweb, label)
eval/                 export_labels.py (build the 50 pairs), evaluate.py (agent vs baseline vs labels)
```

## Run
```
python -m venv .venv && .venv\Scripts\activate      # Windows (use source .venv/bin/activate elsewhere)
pip install -r requirements.txt
copy .env.example .env                               # then put your MISTRAL_API_KEY in it
python run.py                                        # fetch yesterday's tenders, analyse, open the dashboard
python run.py --days 7                               # larger window
```

## Evaluation
50 labeled pairs = 5 fictional SME profiles x 10 real BOAMP tenders (7 plausible + 3 random per profile).
```
python -m eval.export_labels      # (already done) writes data/eval_tenders.json + data/labels_template.csv
# fill the `label` column (go / no-go), save as data/labels.csv
python run.py eval                # writes eval/results.md and eval/results.csv
```
It reports agreement overall and per profile, go precision/recall, confusion matrices and every agent error with its reasons,
against a **keyword baseline** (profile keywords in the object/text, minus exclusion keywords).

### Results
_To be filled after labeling and running `python run.py eval` (see `eval/results.md`)._

## Limits
- Only the BOAMP notice text is read. The DCE/RC (where most eligibility details live) sits on buyer platforms and is not downloaded; requirements deferred to the RC are treated as unknown, not blocking.
- Some notices have no CPV code; the pre-filter then relies on keywords in the object.
- Profiles are fictional, labels come from one person, 50 pairs is a small sample.
- Notices with a corrective (rectificatif) are new BOAMP records and are not linked to the original.
- The pre-filter can wrongly drop a relevant tender; evaluation bypasses it to measure the decision itself.

## Next steps
Download and read the DCE/RC documents; draft the technical response; similarity with past answered tenders; multi-company SaaS.
