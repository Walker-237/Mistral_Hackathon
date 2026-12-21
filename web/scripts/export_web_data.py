"""Prepare the static data the web front end reads. Standard library only; nothing here touches the agent.

Run from the repo root after `python run.py export-demo`:
    python web/scripts/export_web_data.py
Writes web/data/demo_results.json (copy of data/demo_results.json) and web/data/meta.json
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
    """Copy the decision prompt and constants out of tenderwatch/decide.py (read with ast, the file is not modified or imported)."""
    tree = ast.parse((ROOT / "tenderwatch" / "decide.py").read_text(encoding="utf-8"))
    wanted = {"SYSTEM", "RC_CHECK", "THIN_NOTICE_CHARS", "NOTICE_CHARS", "PURCHASE_TYPES", "CONFIDENCE"}
    spec = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) and node.targets[0].id in wanted:
            spec[node.targets[0].id] = ast.literal_eval(node.value)
    assert wanted == set(spec), wanted - set(spec)
    (OUT / "agent_spec.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")


def export_pool(con):
    """Notices that already have an extraction in demo_results.json, with their text (cut at the 12000 characters the agent reads)."""
    demo = json.loads((ROOT / "data" / "demo_results.json").read_text(encoding="utf-8"))
    ids = sorted({r["idweb"] for r in demo if r["status"] == "processed" and r["extraction"]})
    q = ",".join("?" * len(ids))
    pool = []
    for idweb, objet, buyer, dept, deadline, url, cpv, text, extraction in con.execute(
            f"SELECT idweb, objet, buyer, dept, deadline, url, cpv, text, extraction FROM tenders WHERE idweb IN ({q}) AND extraction IS NOT NULL", ids):
        pool.append({"idweb": idweb, "objet": objet, "buyer": buyer, "dept": dept, "deadline": deadline, "url": url, "cpv": cpv,
                     "text": (text or "")[:12000], "extraction": json.loads(extraction)})
    (OUT / "pool.json").write_text(json.dumps(pool, ensure_ascii=False), encoding="utf-8")
    return len(pool)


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
    print("pool:", export_pool(con), "notices")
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
