"""Prepare the static data the web front end reads. Standard library only; nothing here touches the agent.

Run from the repo root after `python run.py export-demo`:
    python web/scripts/export_web_data.py
Writes web/data/agent_spec.json (prompts copied from tenderwatch/), web/data/demo_results.json (copy of data/demo_results.json) and web/data/meta.json
(company profiles, keyword-baseline answers, evaluation tables computed from the labels and eval/results_*.csv).
"""
import ast
import csv
import json
import shutil
import sqlite3
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "web" / "data"
PROFILE_KEYS = ["id", "name", "sector", "description", "team_size", "revenue_eur", "max_contract_eur", "regions",
                "remote_ok", "prefilter", "references_by_sector", "certifications", "not_certified", "services", "excluded_services", "business_units"]


def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def norm(x):
    return "go" if str(x).strip().lower() == "go" else "no-go"


def stats(rows, system, labels):
    n = len(rows)
    ok = sum(norm(r[system]) == labels[(r["profile_id"], r["idweb"])] for r in rows)
    answers = [r for r in rows if norm(r[system]) == "go"]
    tp = sum(labels[(r["profile_id"], r["idweb"])] == "go" for r in answers)
    positives = sum(labels[(r["profile_id"], r["idweb"])] == "go" for r in rows)
    return {"agree": ok, "n": n, "go_answers": len(answers), "tp": tp, "positives": positives}


def eval_set(set_id, title, process, labels_file, results_file, systems):
    labels = {(r["profile_id"], r["idweb"]): norm(r["label"]) for r in read_csv(ROOT / labels_file)}
    rows = read_csv(ROOT / results_file)
    by_profile = defaultdict(list)
    for r in rows:
        r["always_no_go"] = "no-go"
        by_profile[r["profile_id"]].append(r)
    return {
        "id": set_id, "title": title, "process": process,
        "pairs": len(rows), "go": sum(v == "go" for v in labels.values()),
        "systems": [{"name": name, **stats(rows, col, labels),
                     "by_profile": {p: stats(g, col, labels) for p, g in by_profile.items()}} for name, col in systems],
    }


def export_agent_spec():
    """Copy the extraction and decision prompts out of tenderwatch/extract.py and decide.py (read with ast: not imported, not modified)."""
    spec = {}
    for fname, wanted, rename in [("decide.py", {"SYSTEM", "RC_CHECK", "THIN_NOTICE_CHARS", "NOTICE_CHARS", "PURCHASE_TYPES", "CONFIDENCE"}, {}),
                                  ("extract.py", {"SYSTEM"}, {"SYSTEM": "EXTRACT_SYSTEM"})]:
        tree = ast.parse((ROOT / "tenderwatch" / fname).read_text(encoding="utf-8"))
        found = {}
        for node in tree.body:
            if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) and node.targets[0].id in wanted:
                found[node.targets[0].id] = ast.literal_eval(node.value)
        assert wanted == set(found), (fname, wanted - set(found))
        spec.update({rename.get(k, k): v for k, v in found.items()})
    (OUT / "agent_spec.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / "data" / "demo_results.json", OUT / "demo_results.json")

    profiles = []
    for p in sorted((ROOT / "data" / "profiles").glob("*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        profiles.append({k: d.get(k) for k in PROFILE_KEYS})

    con = sqlite3.connect(ROOT / "data" / "tenders.db")
    baseline = defaultdict(dict)
    for pid, idweb, b in con.execute("SELECT profile_id, idweb, baseline_decision FROM decisions"):
        baseline[pid][idweb] = b

    export_agent_spec()
    lo, hi = con.execute("SELECT MIN(dateparution), MAX(dateparution) FROM tenders").fetchone()

    dev = [("Always no-go", "always_no_go"), ("Keyword baseline", "baseline"), ("Agent, original run", "agent_v1"),
           ("Agent, after error analysis", "agent")]
    hold = [("Always no-go", "always_no_go"), ("Keyword baseline", "baseline"), ("Agent", "agent")]
    sets = [
        eval_set("v1", "Development set, labels v1", "Blind labels from one labeler, done quickly, reasons mostly generic.",
                 "data/labels.csv", "eval/results_after_fixes.csv", dev),
        eval_set("v2", "Development set, labels v2",
                 "The same labeler revised v1 after seeing the agent's disagreements (9 of 13 GO labels reversed). Not independent of the agent.",
                 "data/labels_v2.csv", "eval/results_after_fixes.csv", dev),
        eval_set("holdout", "Hold-out, 20 new pairs",
                 "Blind labels on pairs never seen before, with the agent, rules and prompt frozen. The only clean test.",
                 "data/holdout_labels.csv", "eval/results_holdout.csv", hold),
    ]
    (OUT / "meta.json").write_text(json.dumps({"profiles": profiles, "baseline": baseline, "evaluation": sets, "published": [lo, hi]},
                                              ensure_ascii=False), encoding="utf-8")
    print("wrote", OUT / "meta.json", "|", {s["id"]: [(x["name"], f'{x["agree"]}/{x["n"]}') for x in s["systems"]] for s in sets})


if __name__ == "__main__":
    main()
